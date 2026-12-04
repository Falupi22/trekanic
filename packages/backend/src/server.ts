import { createServer } from "node:http"
import MongoStore from "connect-mongo"
import mongoose from "mongoose"
import { createApp } from "./app"
import { Config } from "./config"
import { connectDb } from "./db"
import { initRealtime } from "./realtime"
import { syncSlots } from "./services/appointments"
import { appointmentEvents } from "./services/events"
import { notifyCustomerByEmail } from "./services/mailer"

const main = async () => {
  await connectDb(Config.dbConnectionString)
  await mongoose.connection.syncIndexes()
  await syncSlots()

  const store = MongoStore.create({
    client: mongoose.connection.getClient(),
    collectionName: "sessions",
    ttl: 7 * 24 * 60 * 60,
  })
  const { app, sessionMiddleware } = createApp(store)
  const server = createServer(app)
  initRealtime(server, sessionMiddleware)
  appointmentEvents.subscribe(notifyCustomerByEmail)

  server.listen(Config.port, () => console.log(`Trekanic API listening on :${Config.port}`))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
