import mongoose, { Schema } from "mongoose"

const HISTORY_DAYS = 180

/**
 * One entry in a user's alert history: a change to one of their appointments (customers),
 * or a booking change made by a customer (admins). Kept for HISTORY_DAYS, then removed by MongoDB.
 */
const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["created", "updated", "cancelled", "holdTaken"], required: true },
    byAdmin: { type: Boolean, default: false },
    service: { type: String, required: true },
    datetime: { type: Date, required: true },
    previousDatetime: { type: Date },
    customerEmail: { type: String }, // admins only: who the booking belongs to
    read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)
notificationSchema.index({ user: 1, createdAt: -1 })
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: HISTORY_DAYS * 24 * 60 * 60 })

export const NotificationModel = mongoose.model("Notification", notificationSchema, "notifications")
