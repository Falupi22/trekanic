import { Types } from "mongoose"
import { NotificationModel, UserModel } from "../models"
import type { TakenHold } from "./appointments"
import { AppointmentEvent, appointmentEvents } from "./events"

const HISTORY_LIMIT = 50

export interface NotificationDTO {
  id: string
  type: AppointmentEvent["type"] | "holdTaken"
  byAdmin: boolean
  service: string
  datetime: string
  previousDatetime?: string
  customerEmail?: string
  read: boolean
  createdAt: string
}

/**
 * Who keeps a record of the event: the customer always (their own bookings included, so the history
 * is complete), and the admins when the customer made the change (an admin's own edits aren't news to them).
 */
export const recipientsOf = async (event: AppointmentEvent): Promise<{ id: string; isAdmin: boolean }[]> => {
  const customer = { id: event.appointment.customerId, isAdmin: false }
  if (event.byAdmin) return [customer]
  const admins = await UserModel.find({ isAdmin: true }).select("_id").lean()
  return [
    customer,
    ...admins.filter((a) => String(a._id) !== customer.id).map((a) => ({ id: String(a._id), isAdmin: true })),
  ]
}

export const recordNotifications = async (event: AppointmentEvent) => {
  const { appointment, type, byAdmin, previousDatetime } = event
  const recipients = await recipientsOf(event)
  const customerEmail =
    appointment.customerEmail ??
    (recipients.some((r) => r.isAdmin)
      ? (await UserModel.findById(appointment.customerId).select("email").lean())?.email
      : undefined)
  await NotificationModel.insertMany(
    recipients.map(({ id, isAdmin }) => ({
      user: new Types.ObjectId(id),
      type,
      byAdmin,
      service: appointment.issue.description,
      datetime: appointment.datetime,
      previousDatetime,
      ...(isAdmin && customerEmail ? { customerEmail } : {}),
    })),
  )
  return recipients
}

/** Saves the history entries, then tells live listeners (sockets, mailer). History failures never block the change. */
export const announce = async (event: AppointmentEvent) => {
  try {
    await recordNotifications(event)
  } catch (error) {
    console.error("[notifications] could not record history", error)
  }
  appointmentEvents.publish(event)
}

/** Tells each customer whose hold an admin took: a history entry, then a live message. */
export const announceHoldsTaken = async (taken: TakenHold[]) => {
  if (!taken.length) return
  try {
    await NotificationModel.insertMany(
      taken.map((t) => ({
        user: new Types.ObjectId(t.userId),
        type: "holdTaken",
        byAdmin: true,
        service: t.service ?? "your booking",
        datetime: t.datetime,
      })),
    )
  } catch (error) {
    console.error("[notifications] could not record history", error)
  }
  for (const t of taken)
    appointmentEvents.holdTaken({ userId: t.userId, holdId: t.holdId, datetime: t.datetime.toISOString() })
}

export const listNotifications = async (userId: string): Promise<{ items: NotificationDTO[]; unread: number }> => {
  const [docs, unread] = await Promise.all([
    NotificationModel.find({ user: userId }).sort({ createdAt: -1 }).limit(HISTORY_LIMIT).lean(),
    NotificationModel.countDocuments({ user: userId, read: false }),
  ])
  return {
    unread,
    items: docs.map((doc) => ({
      id: String(doc._id),
      type: doc.type as NotificationDTO["type"],
      byAdmin: Boolean(doc.byAdmin),
      service: doc.service,
      datetime: doc.datetime.toISOString(),
      ...(doc.previousDatetime ? { previousDatetime: doc.previousDatetime.toISOString() } : {}),
      ...(doc.customerEmail ? { customerEmail: doc.customerEmail } : {}),
      read: Boolean(doc.read),
      createdAt: (doc.createdAt as Date).toISOString(),
    })),
  }
}

export const markAllRead = (userId: string) =>
  NotificationModel.updateMany({ user: userId, read: false }, { $set: { read: true } })
