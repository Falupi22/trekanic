import mongoose, { InferSchemaType, Schema } from "mongoose"

const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String },
  /** Plaintext password from Trekanic 1.x; hashed and removed on the user's next login. */
  password: { type: String, select: false },
  isAdmin: { type: Boolean, default: false },
})

export type User = InferSchemaType<typeof userSchema> & { _id: mongoose.Types.ObjectId }
export const UserModel = mongoose.model("User", userSchema, "users")
