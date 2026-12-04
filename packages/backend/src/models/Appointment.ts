import mongoose, { Schema } from "mongoose"

const appointmentSchema = new Schema({
  issue: { type: Schema.Types.ObjectId, ref: "Issue", required: true },
  datetime: { type: Date, required: true, index: true },
  description: { type: String, required: true, maxLength: 250 },
  customer: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  mechanic: { type: Schema.Types.ObjectId, ref: "Mechanic", required: true },
  product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  /** Client-generated key that makes retried "create" requests safe (no duplicate bookings). */
  idempotencyKey: { type: String },
})
appointmentSchema.index(
  { customer: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } },
)
export const AppointmentModel = mongoose.model("Appointment", appointmentSchema, "appointments")

/**
 * One document per (mechanic, hour) that is booked. The unique index makes double-booking
 * impossible even when two requests race for the same slot.
 *
 * A *hold* is the same document with `heldBy` and `expiresAt`: a customer picked the time in the
 * booking form and has a few minutes to confirm. MongoDB deletes it after `expiresAt` (TTL index);
 * the code also ignores and clears expired holds itself, since the TTL sweep runs only once a minute.
 * Admins outrank holds: an admin booking a held time takes it, and the customer is told.
 */
const slotSchema = new Schema({
  mechanic: { type: Schema.Types.ObjectId, required: true },
  start: { type: Date, required: true },
  appointment: { type: Schema.Types.ObjectId, required: true, index: true },
  heldBy: { type: Schema.Types.ObjectId, index: true },
  expiresAt: { type: Date },
  heldService: { type: String }, // what the hold was for, to word the "your time was taken" message
})
slotSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
slotSchema.index({ mechanic: 1, start: 1 }, { unique: true })
slotSchema.index({ start: 1 })
export const SlotModel = mongoose.model("Slot", slotSchema, "slots")
