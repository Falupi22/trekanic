import { EventEmitter } from "node:events"
import { AppointmentDTO } from "./appointments"

export type AppointmentEventType = "created" | "updated" | "cancelled"

export interface AppointmentEvent {
  type: AppointmentEventType
  appointment: AppointmentDTO
  previousDatetime?: string
  byAdmin: boolean
}

export interface HoldTakenEvent {
  userId: string
  holdId: string
  datetime: string
}

/** In-process bus: routes publish, the realtime layer (and mailer) subscribe. */
class AppointmentEvents extends EventEmitter {
  /** Free hours changed without an appointment change (a hold was placed, released or expired). */
  availabilityChanged(days: string[]) {
    if (days.length) this.emit("availability", days)
  }
  onAvailability(listener: (days: string[]) => void) {
    this.on("availability", listener)
    return () => this.off("availability", listener)
  }
  /** An admin booked a time a customer was holding: the hold is gone. */
  holdTaken(event: HoldTakenEvent) {
    this.emit("holdTaken", event)
  }
  onHoldTaken(listener: (event: HoldTakenEvent) => void) {
    this.on("holdTaken", listener)
    return () => this.off("holdTaken", listener)
  }
  publish(event: AppointmentEvent) {
    this.emit("appointment", event)
  }
  subscribe(listener: (event: AppointmentEvent) => void) {
    this.on("appointment", listener)
    return () => this.off("appointment", listener)
  }
}

export const appointmentEvents = new AppointmentEvents()
