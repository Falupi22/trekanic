/**
 * Loads the workshop catalogue into the database from DB_CONNECTION_STRING. Safe to run repeatedly.
 *   npm run seed -w @trekanic/backend
 * Then create accounts with scripts/create-user.ts.
 */
import mongoose from "mongoose"
import { Config } from "../src/config"
import { connectDb } from "../src/db"
import { importCatalog } from "../src/seed/catalog"

const main = async () => {
  await connectDb(Config.dbConnectionString)
  await mongoose.connection.syncIndexes()
  console.log("Imported:", await importCatalog())
  await mongoose.disconnect()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
