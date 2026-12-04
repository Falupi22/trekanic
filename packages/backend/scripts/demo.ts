/**
 * Local demo: runs the API on a throw-away in-memory MongoDB with sample data. Nothing is persisted.
 *   npm run demo -w @trekanic/backend      then sign in as customer@example.com / customer-password
 *                                                      or admin@example.com / admin-password
 */
import { createServer } from "node:http"
import { MongoMemoryServer } from "mongodb-memory-server"
import mongoose from "mongoose"
import { createApp } from "../src/app"
import { Config } from "../src/config"
import { connectDb } from "../src/db"
import { AlertModel, IssueModel, UserModel } from "../src/models"
import { importCatalog } from "../src/seed/catalog"
import { initRealtime } from "../src/realtime"
import { hashPassword } from "../src/services/auth"
import { createAppointment } from "../src/services/appointments"
import { addDays, atBusinessHour, businessDate, dayOfWeek } from "../src/utils/time"

const seed = async () => {
  await importCatalog() // CTC's real categories, services and mechanics
  const issues = await IssueModel.find().limit(8).lean()
  await AlertModel.create([{ date: new Date(), title: "Spring service week: 10% off annual services." }])
  const [customer, other] = await UserModel.create([
    { email: "customer@example.com", passwordHash: await hashPassword("customer-password") },
    { email: "rider@example.com", passwordHash: await hashPassword("rider-password") },
    { email: "admin@example.com", passwordHash: await hashPassword("admin-password"), isAdmin: true },
  ])

  // A busy-looking week: appointments on the coming working days.
  let day = addDays(businessDate(new Date()), 1)
  let n = 0
  for (let added = 0; added < 4; day = addDays(day, 1)) {
    if ([5, 6].includes(dayOfWeek(day))) continue
    for (const hour of [9, 11, 13, 16]) {
      const user = n % 3 === 0 ? customer : other
      const issue = issues[n % issues.length]
      await createAppointment(
        { id: String(user._id), isAdmin: false, email: user.email },
        {
          issue: String(issue._id),
          description: "Sample booking",
          catalogNumber: 1000 + n,
          datetime: atBusinessHour(day, hour),
        },
      ).catch(() => undefined)
      n++
    }
    added++
  }
}

const main = async () => {
  const mongo = await MongoMemoryServer.create()
  await connectDb(mongo.getUri())
  await mongoose.connection.syncIndexes()
  await seed()
  const { app, sessionMiddleware } = createApp()
  const server = createServer(app)
  initRealtime(server, sessionMiddleware)
  server.listen(Config.port, () => console.log(`Trekanic demo API on :${Config.port} (in-memory data)`))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
