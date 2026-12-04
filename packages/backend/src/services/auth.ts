import bcrypt from "bcrypt"
import { timingSafeEqual } from "node:crypto"
import { UserModel } from "../models"

const ROUNDS = 12
// Compared against when the email is unknown, so response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", ROUNDS)

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export const hashPassword = (password: string) => bcrypt.hash(password, ROUNDS)

/** Returns the user when the credentials are right. Upgrades plaintext passwords from Trekanic 1.x to bcrypt. */
export const verifyCredentials = async (email: string, password: string) => {
  const user = await UserModel.findOne({ email: email.toLowerCase() }).select("+password")
  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH)
    return null
  }
  if (user.passwordHash) {
    return (await bcrypt.compare(password, user.passwordHash)) ? user : null
  }
  if (user.password && safeEqual(user.password, password)) {
    user.passwordHash = await hashPassword(password)
    user.password = undefined
    await user.save()
    return user
  }
  return null
}
