// Usage: npm run delete-user -w @trekanic/backend -- <email>
// Answers a privacy deletion request: removes the account and all of its data. Cannot be undone.
import mongoose from "mongoose"
import { Config } from "../src/config"
import { connectDb } from "../src/db"
import { deleteCustomerData } from "../src/services/privacy"

const [email] = process.argv.slice(2)
if (!email) {
  console.error("Usage: delete-user <email>")
  process.exit(1)
}

connectDb(Config.dbConnectionString)
  .then(async () => {
    const result = await deleteCustomerData(email)
    if (!result) {
      console.error(`No user with the email ${email}`)
      process.exitCode = 1
      return
    }
    console.log(
      `Deleted ${email}: ${result.appointments} appointment(s), ${result.notifications} alert(s), ${result.sessions} session(s).`,
    )
  })
  .finally(() => mongoose.disconnect())
