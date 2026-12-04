export interface User {
  id: string
  email: string
  isAdmin: boolean
}

export interface Appointment {
  id: string
  datetime: string
  durationHours: number
  description: string
  issue: {
    id: string
    description: string
    price: number | null
    category: { id: string; name: string; iconSvg: string }
  }
  product: { catalogNumber: number; name: string }
  mechanic: { id: string; fullName: string }
  customerId: string
  customerEmail?: string
}

export interface IssueCategory {
  id: string
  name: string
  iconSvg: string
  durationHours: number
  issues: { id: string; description: string; price: number | null }[]
}

export interface Mechanic {
  id: string
  fullName: string
}

export interface Alert {
  id: string
  date: string
  title: string
}

/** Free start hours per workshop day ("YYYY-MM-DD"). */
export type Availability = Record<string, number[]>

export interface AppointmentInput {
  issue: string
  description: string
  catalogNumber: number
  datetime: string
  mechanic?: string
  /** A time the user is holding (see Hold); the booking then uses exactly those slots. */
  holdId?: string
}

/** A time kept for this user for a few minutes while they finish the booking form. */
export interface Hold {
  id: string
  datetime: string
  expiresAt: string
}

/** One entry in the notifications list. */
export interface HistoryEntry {
  id: string
  type: "created" | "updated" | "cancelled" | "holdTaken"
  byAdmin: boolean
  service: string
  datetime: string
  previousDatetime?: string
  customerEmail?: string // only in admins' history
  read: boolean
  createdAt: string
}

export interface History {
  items: HistoryEntry[]
  unread: number
}
