import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import mongoose from "mongoose"
import request from "supertest"
import { SlotModel, UserModel } from "../src/models"
import { appointmentEvents, HoldTakenEvent } from "../src/services/events"
import { at, counts, makeApp, nextWorkingDay, ORIGIN, seed, signIn, startDb, stopDb } from "./helpers"

let app: ReturnType<typeof makeApp>
let data: Awaited<ReturnType<typeof seed>>
const day = nextWorkingDay()

beforeAll(async () => {
  await startDb()
  app = makeApp()
})
afterAll(stopDb)
beforeEach(async () => {
  data = await seed()
})

const booking = (hour = 10, overrides = {}) => ({
  issue: String(data.brakes._id),
  description: "Squeaky brakes",
  catalogNumber: 1234,
  datetime: at(day, hour),
  ...overrides,
})

describe("authentication", () => {
  it("rejects wrong passwords and NoSQL operator injection", async () => {
    const post = (body: object) => request(app).post("/login").set("X-Requested-With", "XMLHttpRequest").send(body)
    expect((await post({ email: "bob@example.com", password: "nope" })).status).toBe(401)
    expect((await post({ email: "nobody@example.com", password: "nope" })).status).toBe(401)
    expect((await post({ email: { $ne: null }, password: { $ne: null } })).status).toBe(400)
    expect((await post({ email: "bob@example.com", password: { $gt: "" } })).status).toBe(400)
  })

  it("upgrades legacy plaintext passwords to bcrypt on first login", async () => {
    const { send } = await signIn(app, "alice@example.com", "legacy-pass")
    const user = await UserModel.findOne({ email: "alice@example.com" }).select("+password").lean()
    if (!user) throw new Error("user was not created")
    expect(user.password).toBeUndefined()
    expect(user.passwordHash).toMatch(/^\$2[aby]\$/)
    const me = await send("get", "/session")
    expect(me.body).toEqual({ id: String(data.alice._id), email: "alice@example.com", isAdmin: false })
    await signIn(app, "alice@example.com", "legacy-pass") // still works after migration
  })

  it("never returns password data and ends the session on logout", async () => {
    const { send } = await signIn(app, "bob@example.com", "bob-password")
    expect(JSON.stringify((await send("get", "/session")).body)).not.toMatch(/password/i)
    expect((await send("post", "/logout")).status).toBe(204)
    expect((await send("get", "/session")).status).toBe(401)
  })

  it("locks out an email after 10 failed attempts", async () => {
    const attempt = () =>
      request(app)
        .post("/login")
        .set("X-Requested-With", "XMLHttpRequest")
        .send({ email: "locked@example.com", password: "guess" })
    for (let i = 0; i < 10; i++) expect((await attempt()).status).toBe(401)
    expect((await attempt()).status).toBe(429)
  })

  it("requires a session for appointment endpoints", async () => {
    expect((await request(app).get("/appointments")).status).toBe(401)
  })
})

describe("CSRF and CORS", () => {
  it("blocks state-changing requests without the custom header or from foreign origins", async () => {
    const { agent } = await signIn(app, "bob@example.com", "bob-password")
    expect((await agent.post("/appointments").send(booking())).status).toBe(403)
    expect(
      (
        await agent
          .post("/appointments")
          .set("X-Requested-With", "XMLHttpRequest")
          .set("Origin", "https://evil.example")
          .send(booking())
      ).status,
    ).toBe(403)
  })

  it("only allows configured origins", async () => {
    const ok = await request(app)
      .options("/appointments")
      .set("Origin", ORIGIN)
      .set("Access-Control-Request-Method", "POST")
    expect(ok.headers["access-control-allow-origin"]).toBe(ORIGIN)
    const evil = await request(app)
      .options("/appointments")
      .set("Origin", "https://evil.example")
      .set("Access-Control-Request-Method", "POST")
    expect(evil.headers["access-control-allow-origin"]).toBeUndefined()
  })

  it("sends security headers", async () => {
    const res = await request(app).get("/health")
    expect(res.headers["x-content-type-options"]).toBe("nosniff")
    expect(res.headers["x-powered-by"]).toBeUndefined()
  })
})

describe("booking", () => {
  it("creates an appointment and returns it without other customers' data", async () => {
    const { send } = await signIn(app, "bob@example.com", "bob-password")
    const res = await send("post", "/appointments").send(booking())
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      datetime: at(day, 10),
      durationHours: 1,
      issue: { description: "Brake tuning" },
      product: { catalogNumber: 1234 },
    })
    expect(res.body.customerEmail).toBeUndefined()
    expect(await counts()).toEqual({ appointments: 1, slots: 1 })
  })

  it("treats a retried request with the same Idempotency-Key as one booking", async () => {
    const { send } = await signIn(app, "bob@example.com", "bob-password")
    const [first, second] = await Promise.all([
      send("post", "/appointments").set("Idempotency-Key", "abc-123").send(booking()),
      send("post", "/appointments").set("Idempotency-Key", "abc-123").send(booking()),
    ])
    expect([first.status, second.status].sort()).toEqual([200, 201])
    expect(first.body.id).toBe(second.body.id)
    expect(await counts()).toEqual({ appointments: 1, slots: 1 })
  })

  it("never double-books: concurrent requests for the last slots get a 409", async () => {
    const users = [
      await signIn(app, "bob@example.com", "bob-password"),
      await signIn(app, "admin@example.com", "admin-password"),
      await signIn(app, "alice@example.com", "legacy-pass"),
    ]
    const results = await Promise.all(users.map(({ send }) => send("post", "/appointments").send(booking(12))))
    expect(results.map((r) => r.status).sort()).toEqual([201, 201, 409]) // two mechanics
    expect(await counts()).toEqual({ appointments: 2, slots: 2 })
  })

  it.each([
    ["in the past", { datetime: new Date(Date.now() - 3600000).toISOString() }, 422],
    ["outside opening hours", { datetime: at(day, 6) }, 422],
    ["not on the hour", { datetime: new Date(Date.parse(at(day, 10)) + 15 * 60000).toISOString() }, 422],
    ["a long description", { description: "x".repeat(251) }, 400],
    ["an unknown issue", { issue: "0123456789abcdef01234567" }, 400],
    ["extra fields", { customer: "0123456789abcdef01234567" }, 400],
  ])("rejects %s", async (_name, overrides, status) => {
    const { send } = await signIn(app, "bob@example.com", "bob-password")
    expect((await send("post", "/appointments").send(booking(10, overrides))).status).toBe(status)
  })

  it("availability hides fully booked hours and honours the job length", async () => {
    const bob = await signIn(app, "bob@example.com", "bob-password")
    const admin = await signIn(app, "admin@example.com", "admin-password")
    const mine = (await bob.send("post", "/appointments").send(booking(10))).body
    await admin.send("post", "/appointments").send(booking(10))

    const free = async (issue = String(data.brakes._id), exclude?: string) =>
      (
        await bob
          .send("get", "/appointments/availability")
          .query({ from: day, days: 1, issue, ...(exclude ? { exclude } : {}) })
      ).body[day]

    expect(await free()).not.toContain(10)
    expect(await free()).toContain(11)
    expect(await free(String(data.overhaul._id))).not.toContain(9) // 9-11 would overlap 10
    expect(await free(String(data.brakes._id), mine.id)).toContain(10) // rescheduling: my own slot counts as free
  })
})

describe("changing appointments", () => {
  it("lets customers reschedule and cancel only their own appointments", async () => {
    const bob = await signIn(app, "bob@example.com", "bob-password")
    const alice = await signIn(app, "alice@example.com", "legacy-pass")
    const { id } = (await bob.send("post", "/appointments").send(booking(10))).body

    expect((await alice.send("patch", `/appointments/${id}`).send({ description: "hijack" })).status).toBe(404)
    expect((await alice.send("delete", `/appointments/${id}`)).status).toBe(404)
    expect(
      (await bob.send("patch", `/appointments/${id}`).send({ mechanic: String(data.mechanics[1]._id) })).status,
    ).toBe(403)

    const moved = await bob.send("patch", `/appointments/${id}`).send({ datetime: at(day, 15) })
    expect(moved.status).toBe(200)
    expect(moved.body.datetime).toBe(at(day, 15))
    const slots = await SlotModel.find().lean()
    expect(slots.map((s) => s.start.toISOString())).toEqual([at(day, 15)])

    expect((await bob.send("delete", `/appointments/${id}`)).status).toBe(204)
    expect(await counts()).toEqual({ appointments: 0, slots: 0 })
  })

  it("lets admins list everything and assign a specific mechanic", async () => {
    const bob = await signIn(app, "bob@example.com", "bob-password")
    const admin = await signIn(app, "admin@example.com", "admin-password")
    const { id, mechanic } = (await bob.send("post", "/appointments").send(booking(10))).body
    const other = data.mechanics.map((m) => String(m._id)).find((m) => m !== mechanic.id)
    if (!other) throw new Error("need a second mechanic")

    expect((await bob.send("get", "/admin/appointments").query({ from: at(day, 0), to: at(day, 23) })).status).toBe(403)
    const list = await admin.send("get", "/admin/appointments").query({ from: at(day, 0), to: at(day, 23) })
    expect(list.body).toHaveLength(1)
    expect(list.body[0].customerEmail).toBe("bob@example.com")

    const res = await admin.send("patch", `/appointments/${id}`).send({ mechanic: other })
    expect(res.status).toBe(200)
    expect(res.body.mechanic.id).toBe(other)
  })
})

describe("alert history", () => {
  it("records changes for the customer and the admins, privately, and marks them read", async () => {
    const bob = await signIn(app, "bob@example.com", "bob-password")
    const alice = await signIn(app, "alice@example.com", "legacy-pass")
    const admin = await signIn(app, "admin@example.com", "admin-password")
    const { id } = (await bob.send("post", "/appointments").send(booking(10))).body
    await admin.send("patch", `/appointments/${id}`).send({ datetime: at(day, 14) })
    await admin.send("delete", `/appointments/${id}`)

    const mine = (await bob.send("get", "/notifications")).body
    expect(mine.unread).toBe(3)
    expect(mine.items.map((n: { type: string; byAdmin: boolean }) => `${n.type}:${n.byAdmin}`)).toEqual([
      "cancelled:true",
      "updated:true",
      "created:false",
    ])
    expect(mine.items[1]).toMatchObject({
      service: "Brake tuning",
      datetime: at(day, 14),
      previousDatetime: at(day, 10),
    })
    expect(mine.items[0].customerEmail).toBeUndefined()

    // The admin only hears about what the customer did, with the customer's email.
    const adminView = (await admin.send("get", "/notifications")).body
    expect(adminView.items).toHaveLength(1)
    expect(adminView.items[0]).toMatchObject({ type: "created", customerEmail: "bob@example.com" })

    expect((await alice.send("get", "/notifications")).body).toEqual({ unread: 0, items: [] })
    expect((await request(app).get("/notifications")).status).toBe(401)

    expect((await bob.send("post", "/notifications/read")).status).toBe(204)
    expect((await bob.send("get", "/notifications")).body.unread).toBe(0)
    expect((await admin.send("get", "/notifications")).body.unread).toBe(1)
  })
})

describe("holding a time while booking", () => {
  const free = async (user: Awaited<ReturnType<typeof signIn>>) =>
    (await user.send("get", "/appointments/availability").query({ from: day, days: 1, issue: String(data.brakes._id) }))
      .body[day] as number[]

  it("keeps the time for the holder only, and the booking uses the held slot", async () => {
    // Two mechanics: two holds on 10:00 take the hour away from everyone else.
    const bob = await signIn(app, "bob@example.com", "bob-password")
    const alice = await signIn(app, "alice@example.com", "legacy-pass")
    const admin = await signIn(app, "admin@example.com", "admin-password")
    const bobHold = await bob
      .send("post", "/appointments/holds")
      .send({ issue: String(data.brakes._id), datetime: at(day, 10) })
    expect(bobHold.status).toBe(201)
    expect(new Date(bobHold.body.expiresAt).getTime() - Date.now()).toBeGreaterThan(4.5 * 60 * 1000)
    expect(
      (await alice.send("post", "/appointments/holds").send({ issue: String(data.brakes._id), datetime: at(day, 10) }))
        .status,
    ).toBe(201)

    const carol = await signIn(app, "carol@example.com", "carol-password")
    expect(await free(carol)).not.toContain(10)
    expect(await free(bob)).toContain(10) // your own hold doesn't hide the time from you
    expect((await carol.send("post", "/appointments").send(booking(10))).status).toBe(409)
    expect(
      (await admin.send("post", "/appointments/holds").send({ issue: String(data.brakes._id), datetime: at(day, 10) }))
        .status,
    ).toBe(409)

    const booked = await bob.send("post", "/appointments").send(booking(10, { holdId: bobHold.body.id }))
    expect(booked.status).toBe(201)
    const slots = await SlotModel.find().lean()
    expect(slots).toHaveLength(2) // bob's appointment + alice's hold
    expect(slots.filter((s) => s.heldBy)).toHaveLength(1)
  })

  it("gives the time back when the hold runs out, is replaced or is released", async () => {
    const bob = await signIn(app, "bob@example.com", "bob-password")
    const alice = await signIn(app, "alice@example.com", "legacy-pass")
    const hold = (hour: number) =>
      bob.send("post", "/appointments/holds").send({ issue: String(data.brakes._id), datetime: at(day, hour) })

    const first = (await hold(10)).body
    const second = (await hold(11)).body // picking another time replaces the first hold
    expect(await SlotModel.countDocuments({ heldBy: data.bob._id })).toBe(1)
    expect(await SlotModel.countDocuments({ appointment: first.id })).toBe(0)

    await SlotModel.updateMany({ heldBy: data.bob._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } }) // 5 minutes pass
    // The expired hold no longer counts: alice can hold 11:00 and bob can still book it with the other mechanic.
    expect(
      (await alice.send("post", "/appointments/holds").send({ issue: String(data.brakes._id), datetime: at(day, 11) }))
        .status,
    ).toBe(201)
    expect((await bob.send("post", "/appointments").send(booking(11, { holdId: second.id }))).status).toBe(201)

    const third = (await hold(14)).body
    expect((await bob.send("delete", `/appointments/holds/${third.id}`)).status).toBe(204)
    expect(await SlotModel.countDocuments({ appointment: third.id })).toBe(0)
  })

  describe("when an admin wants a time a customer is holding", () => {
    const holdTen = (user: Awaited<ReturnType<typeof signIn>>) =>
      user.send("post", "/appointments/holds").send({ issue: String(data.brakes._id), datetime: at(day, 10) })
    const taken: HoldTakenEvent[] = []
    let stop: () => void
    beforeEach(() => {
      taken.length = 0
      stop = appointmentEvents.onHoldTaken((event) => taken.push(event))
    })
    afterEach(() => stop())

    it("the admin gets the time, and the customer who held it gets a message", async () => {
      const bob = await signIn(app, "bob@example.com", "bob-password")
      const alice = await signIn(app, "alice@example.com", "legacy-pass")
      const admin = await signIn(app, "admin@example.com", "admin-password")
      const holds = [(await holdTen(bob)).body, (await holdTen(alice)).body] // both mechanics held

      expect(await free(admin)).toContain(10) // admins see held times as free
      expect((await admin.send("post", "/appointments").send(booking(10))).status).toBe(201)

      expect(taken).toHaveLength(1)
      const loser = taken[0].userId === String(data.bob._id) ? { user: bob, other: alice } : { user: alice, other: bob }
      expect(holds.map((h) => h.id)).toContain(taken[0].holdId)
      expect(new Date(taken[0].datetime).toISOString()).toBe(at(day, 10))
      expect(await SlotModel.countDocuments({ appointment: taken[0].holdId })).toBe(0)
      expect(await SlotModel.countDocuments({ heldBy: mongoose.trusted({ $exists: true }) })).toBe(1) // the other customer keeps their hold

      const history = (await loser.user.send("get", "/notifications")).body
      expect(history.items[0]).toMatchObject({
        type: "holdTaken",
        byAdmin: true,
        service: data.brakes.description,
        read: false,
      })
      expect(
        (await loser.other.send("get", "/notifications")).body.items.some(
          (i: { type: string }) => i.type === "holdTaken",
        ),
      ).toBe(false)
    })

    it("takes a hold only when no mechanic is free, and never a real appointment", async () => {
      const bob = await signIn(app, "bob@example.com", "bob-password")
      const alice = await signIn(app, "alice@example.com", "legacy-pass")
      const admin = await signIn(app, "admin@example.com", "admin-password")
      await holdTen(bob) // one mechanic held, the other free
      expect((await admin.send("post", "/appointments").send(booking(10))).status).toBe(201)
      expect(taken).toHaveLength(0)
      expect(await SlotModel.countDocuments({ heldBy: data.bob._id })).toBe(1)

      expect((await alice.send("post", "/appointments").send(booking(11))).status).toBe(201)
      expect((await bob.send("post", "/appointments").send(booking(11))).status).toBe(201) // 11:00 fully booked
      expect((await admin.send("post", "/appointments").send(booking(11))).status).toBe(409)
      expect(taken).toHaveLength(0)
    })

    it("works when the admin moves an existing appointment onto the held time", async () => {
      const bob = await signIn(app, "bob@example.com", "bob-password")
      const alice = await signIn(app, "alice@example.com", "legacy-pass")
      const admin = await signIn(app, "admin@example.com", "admin-password")
      const { id } = (await bob.send("post", "/appointments").send(booking(14))).body
      await holdTen(alice)
      await holdTen(bob)
      const moved = await admin.send("patch", `/appointments/${id}`).send({ datetime: at(day, 10) })
      expect(moved.status).toBe(200)
      expect(moved.body.datetime).toBe(at(day, 10))
      expect(taken).toHaveLength(1)
    })
  })

  it("rate-limits bursts of changes per account", async () => {
    const bob = await signIn(app, "bob@example.com", "bob-password")
    const statuses: number[] = []
    for (let i = 0; i < 31; i++)
      statuses.push((await bob.send("delete", "/appointments/aaaaaaaaaaaaaaaaaaaaaaaa")).status)
    expect(statuses.slice(0, 30).every((s) => s === 404)).toBe(true)
    expect(statuses[30]).toBe(429)
  })
})
