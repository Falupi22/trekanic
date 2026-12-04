import { MongoMemoryServer } from "mongodb-memory-server"
import mongoose from "mongoose"
import request from "supertest"
import { createApp } from "../src/app"
import { connectDb } from "../src/db"
import { AppointmentModel, IssueCategoryModel, IssueModel, MechanicModel, SlotModel, UserModel } from "../src/models"
import { hashPassword } from "../src/services/auth"
import { addDays, atBusinessHour, businessDate, dayOfWeek } from "../src/utils/time"

export const ORIGIN = "http://localhost:5173"
let mongo: MongoMemoryServer

export const startDb = async () => {
  mongo = await MongoMemoryServer.create()
  await connectDb(mongo.getUri())
  await mongoose.connection.syncIndexes()
}

export const stopDb = async () => {
  await mongoose.disconnect()
  await mongo?.stop()
}

export const seed = async () => {
  await mongoose.connection.db?.dropDatabase()
  await mongoose.connection.syncIndexes()
  const [short, long] = await IssueCategoryModel.create([
    { name: "Brakes", duration: 1, iconPath: "<svg/>" },
    { name: "Overhaul", duration: 2 },
  ])
  const [brakes, overhaul] = await IssueModel.create([
    { description: "Brake tuning", price: 45, category: short._id },
    { description: "Full service", price: 300, category: long._id },
  ])
  const mechanics = await MechanicModel.create([{ fullName: "Dana" }, { fullName: "Omer" }])
  const [alice, bob, admin, carol] = await UserModel.create([
    { email: "alice@example.com", password: "legacy-pass" }, // Trekanic 1.x plaintext
    { email: "bob@example.com", passwordHash: await hashPassword("bob-password") },
    { email: "admin@example.com", passwordHash: await hashPassword("admin-password"), isAdmin: true },
    { email: "carol@example.com", passwordHash: await hashPassword("carol-password") },
  ])
  return { brakes, overhaul, mechanics, alice, bob, admin, carol }
}

/** A Sunday–Thursday at least two days from now. */
export const nextWorkingDay = (offset = 2) => {
  let day = addDays(businessDate(new Date()), offset)
  while ([5, 6].includes(dayOfWeek(day))) day = addDays(day, 1)
  return day
}

export const at = (day: string, hour: number) => atBusinessHour(day, hour).toISOString()

export const makeApp = () => createApp().app

/** A signed-in supertest agent that sends the CSRF header like the real front-end. */
export const signIn = async (app: ReturnType<typeof makeApp>, email: string, password: string) => {
  const agent = request.agent(app)
  const res = await agent
    .post("/login")
    .set("X-Requested-With", "XMLHttpRequest")
    .set("Origin", ORIGIN)
    .send({ email, password })
  if (res.status !== 200) throw new Error(`login failed: ${res.status}`)
  const send = (method: "get" | "post" | "patch" | "delete", url: string) =>
    agent[method](url).set("X-Requested-With", "XMLHttpRequest").set("Origin", ORIGIN)
  return { agent, send, cookie: res.headers["set-cookie"] as unknown as string[] }
}

export const counts = async () => ({
  appointments: await AppointmentModel.countDocuments(),
  slots: await SlotModel.countDocuments(),
})
