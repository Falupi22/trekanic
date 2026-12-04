// Usage: npx ts-node scripts/create-user.ts <email> <password> [--admin]
import mongoose from "mongoose"
import { Config } from "../src/config"
import { connectDb } from "../src/db"
import { UserModel } from "../src/models"
import { hashPassword } from "../src/services/auth"

const [email, password, flag] = process.argv.slice(2)
if (!email || !password || password.length < 8) {
  console.error("Usage: create-user <email> <password (8+ chars)> [--admin]")
  process.exit(1)
}

connectDb(Config.dbConnectionString)
  .then(async () => {
    await UserModel.findOneAndUpdate(
      { email: email.toLowerCase() },
      { $set: { passwordHash: await hashPassword(password), isAdmin: flag === "--admin" }, $unset: { password: 1 } },
      { upsert: true },
    )
    console.log(`Saved ${email}`)
  })
  .finally(() => mongoose.disconnect())
