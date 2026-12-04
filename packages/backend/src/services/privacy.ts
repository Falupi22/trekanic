import mongoose from "mongoose"
import { AppointmentModel, NotificationModel, SlotModel, UserModel } from "../models"

// Server-built operator queries are marked trusted (see db.ts sanitizeFilter); the email is only matched as a plain value.
const trusted = <T extends object>(filter: T): T => mongoose.trusted(filter)

export interface DeletedCustomer {
  appointments: number
  notifications: number
  sessions: number
}

/**
 * Erases a customer and everything stored about them, for a privacy deletion request:
 * their appointments (and the calendar slots those took), holds, alert history, the admins'
 * alerts that name their email, and their sign-in sessions. Returns null when no such user exists.
 */
export const deleteCustomerData = async (rawEmail: string): Promise<DeletedCustomer | null> => {
  const email = rawEmail.trim().toLowerCase()
  const user = await UserModel.findOne({ email })
  if (!user) return null

  const appointmentIds = (await AppointmentModel.find({ customer: user._id }, { _id: 1 })).map((a) => a._id)
  // Separate queries: sanitizeFilter does not keep a trusted mark inside $or.
  await SlotModel.deleteMany({ appointment: trusted({ $in: appointmentIds }) })
  await SlotModel.deleteMany({ heldBy: user._id })
  const appointments = await AppointmentModel.deleteMany({ customer: user._id })
  const own = await NotificationModel.deleteMany({ user: user._id })
  const aboutThem = await NotificationModel.deleteMany({ customerEmail: email })

  // connect-mongo keeps each session as a JSON string that contains the signed-in user's id.
  const sessions = mongoose.connection.db
    ? await mongoose.connection.db
        .collection("sessions")
        .deleteMany({ session: { $regex: `"userId":"${user._id.toString()}"` } }) // native driver: not sanitized
    : { deletedCount: 0 }

  await UserModel.deleteOne({ _id: user._id })
  return {
    appointments: appointments.deletedCount,
    notifications: own.deletedCount + aboutThem.deletedCount,
    sessions: sessions.deletedCount,
  }
}
