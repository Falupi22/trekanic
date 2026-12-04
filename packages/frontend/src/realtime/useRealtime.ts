import { notifications } from "@mantine/notifications"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { io } from "socket.io-client"
import { API_URL } from "../api/client"
import { Appointment, HistoryEntry, User } from "../api/types"
import { formatDateTime } from "../lib/time"

interface AppointmentEvent {
  appointment: Appointment
  previousDatetime?: string
  byAdmin: boolean
}

/**
 * Wraps text from the database (service names are often Hebrew) in Unicode isolates, so it keeps its own
 * direction inside an English sentence instead of scrambling the words around it.
 */
export const isolate = (text: string) => `⁨${text}⁩`

/** Human message for a change pushed by the server, or null when the user made it themselves. */
export const describeEvent = (
  type: string,
  event: AppointmentEvent,
  user: User,
): { title: string; message: string; color: string } | null => {
  const { appointment, previousDatetime, byAdmin } = event
  const service = isolate(appointment.issue.description)
  if (user.isAdmin) {
    if (type === "created")
      return { title: "New booking", message: `${service}: ${formatDateTime(appointment.datetime)}`, color: "blue" }
    if (byAdmin) return null // made by an admin (possibly this one)
    const verb = type === "cancelled" ? "cancelled" : "changed"
    return {
      title: `Customer ${verb} a booking`,
      message: `${service}: ${formatDateTime(appointment.datetime)}`,
      color: type === "cancelled" ? "red" : "yellow",
    }
  }
  if (!byAdmin) return null
  if (type === "cancelled") {
    return {
      title: "Appointment cancelled",
      message: `The workshop cancelled your ${service} on ${formatDateTime(appointment.datetime)}.`,
      color: "red",
    }
  }
  if (type === "updated") {
    const moved = previousDatetime && previousDatetime !== appointment.datetime
    return {
      title: moved ? "Appointment moved" : "Appointment updated",
      message: moved
        ? `Your ${service} moved from ${formatDateTime(previousDatetime)} to ${formatDateTime(appointment.datetime)}.`
        : `The workshop updated your ${service} on ${formatDateTime(appointment.datetime)}.`,
      color: "yellow",
    }
  }
  return null
}

/** What a customer reads when the workshop books the time they were holding. */
export const describeHoldTaken = (datetime: string) => ({
  title: "Your held time was taken",
  message: `The workshop needed ${formatDateTime(datetime)}, so it's no longer held for you. Please pick another time.`,
  color: "orange",
})

/** Lets the open booking form react when the workshop takes the time it is holding. */
const holdTakenTarget = new EventTarget()
export const onHoldTaken = (listener: (holdId: string) => void) => {
  const handler = (event: Event) => listener((event as CustomEvent<string>).detail)
  holdTakenTarget.addEventListener("taken", handler)
  return () => holdTakenTarget.removeEventListener("taken", handler)
}

/** One notification line, worded for the person reading it. */
export const describeHistory = (entry: HistoryEntry, user: User): { title: string; message: string; color: string } => {
  const { type, byAdmin, datetime, previousDatetime, customerEmail } = entry
  const service = isolate(entry.service)
  const when = formatDateTime(datetime)
  const moved = type === "updated" && previousDatetime && previousDatetime !== datetime
  const message = moved ? `${formatDateTime(previousDatetime)} → ${when}` : when
  if (type === "holdTaken") {
    return {
      title: `The workshop needed the time you were holding for ${service}`,
      message: `${when}. Please pick another time.`,
      color: "orange",
    }
  }
  const color = type === "cancelled" ? "red" : type === "updated" ? "yellow" : "teal"
  if (user.isAdmin && customerEmail) {
    const verb = type === "created" ? "booked" : type === "cancelled" ? "cancelled" : moved ? "rescheduled" : "changed"
    return { title: `${customerEmail} ${verb} ${service}`, message, color }
  }
  if (type === "created")
    return { title: byAdmin ? `The workshop booked ${service} for you` : `You booked ${service}`, message, color }
  if (type === "cancelled")
    return { title: byAdmin ? `The workshop cancelled your ${service}` : `You cancelled ${service}`, message, color }
  return {
    title: byAdmin
      ? `The workshop ${moved ? "moved" : "updated"} your ${service}`
      : `You ${moved ? "rescheduled" : "updated"} ${service}`,
    message,
    color,
  }
}

/**
 * Live updates over socket.io: refreshes lists/availability instantly and tells the user what changed.
 * Returns whether the live connection is up (shown in the header).
 */
export const useRealtime = (user: User | null) => {
  const client = useQueryClient()
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!user) return
    const socket = io(API_URL, { withCredentials: true, transports: ["websocket", "polling"] })
    socket.on("connect", () => setConnected(true))
    socket.on("disconnect", () => setConnected(false))

    const onAppointment = (type: string) => (event: AppointmentEvent) => {
      client.invalidateQueries({ queryKey: ["appointments"] })
      const note = describeEvent(type, event, user)
      if (note) notifications.show({ ...note, autoClose: 8000 })
    }
    const handlers = {
      "appointment:created": onAppointment("created"),
      "appointment:updated": onAppointment("updated"),
      "appointment:cancelled": onAppointment("cancelled"),
      "availability:changed": () => client.invalidateQueries({ queryKey: ["availability"] }),
      "notifications:changed": () => client.invalidateQueries({ queryKey: ["history"] }),
      "hold:taken": ({ holdId, datetime }: { holdId: string; datetime: string }) => {
        holdTakenTarget.dispatchEvent(new CustomEvent("taken", { detail: holdId }))
        client.invalidateQueries({ queryKey: ["availability"] })
        notifications.show({ ...describeHoldTaken(datetime), autoClose: 10000 })
      },
    }
    Object.entries(handlers).forEach(([event, handler]) => socket.on(event, handler))
    // Catch up on anything missed while disconnected (sleep, network change).
    socket.io.on("reconnect", () => client.invalidateQueries({ queryKey: ["appointments"] }))

    return () => {
      socket.disconnect()
      setConnected(false)
    }
  }, [user, client])

  return connected
}
