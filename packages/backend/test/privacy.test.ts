import mongoose from "mongoose"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { AppointmentModel, NotificationModel, SlotModel, UserModel } from "../src/models"
import { deleteCustomerData } from "../src/services/privacy"
import { at, nextWorkingDay, seed, startDb, stopDb } from "./helpers"

beforeAll(startDb)
afterAll(stopDb)

describe("deleteCustomerData", () => {
  it("removes the customer and everything about them, and nothing about others", async () => {
    const { bob, carol, admin, brakes, mechanics } = await seed()
    const day = nextWorkingDay()
    const [bobsBooking, carolsBooking] = await AppointmentModel.create([
      {
        issue: brakes._id,
        datetime: at(day, 10),
        description: "Squeaky brakes",
        customer: bob._id,
        mechanic: mechanics[0]._id,
        product: new mongoose.Types.ObjectId(),
      },
      {
        issue: brakes._id,
        datetime: at(day, 11),
        description: "Carol's bike",
        customer: carol._id,
        mechanic: mechanics[0]._id,
        product: new mongoose.Types.ObjectId(),
      },
    ])
    await SlotModel.create([
      { mechanic: mechanics[0]._id, start: at(day, 10), appointment: bobsBooking._id },
      {
        mechanic: mechanics[1]._id,
        start: at(day, 12),
        appointment: new mongoose.Types.ObjectId(),
        heldBy: bob._id,
        expiresAt: new Date(Date.now() + 60_000),
      },
      { mechanic: mechanics[0]._id, start: at(day, 11), appointment: carolsBooking._id },
    ])
    await NotificationModel.create([
      { user: bob._id, type: "updated", service: "Brake tuning", datetime: at(day, 10) },
      {
        user: admin._id,
        type: "created",
        service: "Brake tuning",
        datetime: at(day, 10),
        customerEmail: "bob@example.com",
      },
      {
        user: admin._id,
        type: "created",
        service: "Brake tuning",
        datetime: at(day, 11),
        customerEmail: "carol@example.com",
      },
    ])
    const db = mongoose.connection.db
    if (!db) throw new Error("not connected")
    const sessions = db.collection("sessions")
    await sessions.insertMany([
      { _id: "s1" as never, session: JSON.stringify({ cookie: {}, userId: bob._id.toString() }) },
      { _id: "s2" as never, session: JSON.stringify({ cookie: {}, userId: carol._id.toString() }) },
    ])

    const result = await deleteCustomerData("  Bob@Example.com ")

    expect(result).toEqual({ appointments: 1, notifications: 2, sessions: 1 })
    expect(await UserModel.exists({ _id: bob._id })).toBeNull()
    expect(await AppointmentModel.countDocuments({ customer: bob._id })).toBe(0)
    expect(await SlotModel.countDocuments({ $or: [{ appointment: bobsBooking._id }, { heldBy: bob._id }] })).toBe(0)
    expect(
      await NotificationModel.countDocuments({ $or: [{ user: bob._id }, { customerEmail: "bob@example.com" }] }),
    ).toBe(0)
    // Carol is untouched.
    expect(await AppointmentModel.countDocuments({ customer: carol._id })).toBe(1)
    expect(await SlotModel.countDocuments({ appointment: carolsBooking._id })).toBe(1)
    expect(await NotificationModel.countDocuments({ customerEmail: "carol@example.com" })).toBe(1)
    expect(await sessions.countDocuments()).toBe(1)
  })

  it("returns null for an unknown email", async () => {
    await seed()
    expect(await deleteCustomerData("nobody@example.com")).toBeNull()
  })
})
