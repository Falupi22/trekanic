import { Appointment, IssueCategory } from "../api/types"
import { atWorkshopHour, workshopDay } from "../lib/time"

export const addDays = (day: string, days: number) => {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** A Sunday–Thursday a few days ahead, in the workshop time zone. */
export const futureDay = (() => {
  let day = addDays(workshopDay(new Date()), 3)
  while ([5, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())) day = addDays(day, 1)
  return day
})()

export const categories: IssueCategory[] = [
  {
    id: "c1",
    name: "Brakes",
    iconSvg: "<svg xmlns='http://www.w3.org/2000/svg'/>",
    durationHours: 1,
    issues: [{ id: "i1", description: "Brake tuning", price: 45 }],
  },
]

export const appointment = (overrides: Partial<Appointment> = {}): Appointment => ({
  id: "a1",
  datetime: atWorkshopHour(futureDay, 10),
  durationHours: 1,
  description: "Squeaky brakes",
  issue: { id: "i1", description: "Brake tuning", price: 45, category: { id: "c1", name: "Brakes", iconSvg: "" } },
  product: { catalogNumber: 1234, name: "Bike" },
  mechanic: { id: "m1", fullName: "Dana" },
  customerId: "u1",
  ...overrides,
})

export const customer = { id: "u1", email: "bob@example.com", isAdmin: false }
