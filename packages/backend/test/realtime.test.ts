import { createServer, Server } from "node:http"
import { AddressInfo } from "node:net"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { io as connect, Socket } from "socket.io-client"
import { createApp } from "../src/app"
import { initRealtime } from "../src/realtime"
import { at, nextWorkingDay, ORIGIN, seed, signIn, startDb, stopDb } from "./helpers"

let server: Server
let url: string
let app: ReturnType<typeof createApp>["app"]
const sockets: Socket[] = []

beforeAll(async () => {
  await startDb()
  const created = createApp()
  app = created.app
  server = createServer(app)
  initRealtime(server, created.sessionMiddleware)
  await new Promise<void>((resolve) => server.listen(0, resolve))
  url = `http://localhost:${(server.address() as AddressInfo).port}`
})
afterAll(async () => {
  sockets.forEach((s) => s.close())
  await new Promise((resolve) => server.close(resolve))
  await stopDb()
})

const open = (cookie?: string[]) =>
  new Promise<Socket>((resolve, reject) => {
    const socket = connect(url, {
      transports: ["websocket"],
      extraHeaders: { ...(cookie ? { Cookie: cookie.join("; ") } : {}), Origin: ORIGIN },
    })
    sockets.push(socket)
    socket.on("connect", () => resolve(socket))
    socket.on("connect_error", reject)
  })

const next = <T>(socket: Socket, event: string) => new Promise<T>((resolve) => socket.once(event, resolve))

describe("realtime updates", () => {
  it("rejects connections without a session", async () => {
    await expect(open()).rejects.toThrow(/unauthorized/)
  })

  it("tells the customer and admins about cancellations and date changes, without leaking emails to others", async () => {
    const data = await seed()
    const day = nextWorkingDay()
    const bob = await signIn(app, "bob@example.com", "bob-password")
    const alice = await signIn(app, "alice@example.com", "legacy-pass")
    const admin = await signIn(app, "admin@example.com", "admin-password")
    const [bobSocket, aliceSocket] = await Promise.all([open(bob.cookie), open(alice.cookie)])

    const aliceHeard: string[] = []
    aliceSocket.onAny((event) => aliceHeard.push(event))

    const created = next(bobSocket, "appointment:created")
    const { id } = (
      await bob
        .send("post", "/appointments")
        .send({ issue: String(data.brakes._id), description: "x", catalogNumber: 1, datetime: at(day, 10) })
    ).body
    expect(((await created) as { appointment: { id: string } }).appointment.id).toBe(id)

    const updated = next<{
      appointment: { datetime: string; customerEmail?: string }
      previousDatetime: string
      byAdmin: boolean
    }>(bobSocket, "appointment:updated")
    const availability = next<{ days: string[] }>(aliceSocket, "availability:changed")
    await admin.send("patch", `/appointments/${id}`).send({ datetime: at(day, 14) })
    const update = await updated
    expect(update).toMatchObject({
      previousDatetime: at(day, 10),
      byAdmin: true,
      appointment: { datetime: at(day, 14) },
    })
    expect(update.appointment.customerEmail).toBeUndefined()
    expect((await availability).days).toEqual([day])

    const cancelled = next<{ appointment: { id: string } }>(bobSocket, "appointment:cancelled")
    await admin.send("delete", `/appointments/${id}`)
    expect((await cancelled).appointment.id).toBe(id)

    expect(aliceHeard.every((event) => event === "availability:changed")).toBe(true)
  })
})
