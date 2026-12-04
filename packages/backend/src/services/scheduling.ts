/**
 * Pure scheduling rules (no database), so they are easy to read and to test.
 * Appointments start on a whole hour and last a whole number of hours; each hour a mechanic
 * is busy is one "slot".
 */
import { addDays, atBusinessHour, businessDate, businessHour, dayOfWeek, HOUR_MS, isWholeHour } from "../utils/time"

export const OPEN_HOUR = 8
export const CLOSE_HOUR = 22
export const CLOSED_WEEKDAYS = [5, 6] // Friday, Saturday
export const MIN_NOTICE_MS = HOUR_MS
export const MAX_DAYS_AHEAD = 90

export const durationHours = (categoryDuration: number | undefined): number =>
  Math.max(1, Math.ceil(Number(categoryDuration) || 1))

/** Start instants of every hour the appointment occupies. */
export const slotStarts = (start: Date, hours: number): Date[] =>
  Array.from({ length: hours }, (_, i) => new Date(start.getTime() + i * HOUR_MS))

/** Returns why `start` can't be booked, or null when it can. */
export const timeProblem = (start: Date, hours: number, now = new Date()): string | null => {
  if (Number.isNaN(start.getTime())) return "Invalid date"
  if (!isWholeHour(start)) return "Appointments start on the hour"
  if (start.getTime() < now.getTime() + MIN_NOTICE_MS) return "Appointments must be booked at least one hour ahead"
  if (start.getTime() > now.getTime() + MAX_DAYS_AHEAD * 24 * HOUR_MS)
    return `Appointments can be booked up to ${MAX_DAYS_AHEAD} days ahead`
  const day = businessDate(start)
  if (CLOSED_WEEKDAYS.includes(dayOfWeek(day))) return "The workshop is closed on Fridays and Saturdays"
  const hour = businessHour(start)
  if (hour < OPEN_HOUR || hour + hours > CLOSE_HOUR)
    return `Appointments must fit between ${OPEN_HOUR}:00 and ${CLOSE_HOUR}:00`
  return null
}

/** busy: mechanicId -> set of slot start timestamps (ms). Returns the start hours with at least one free mechanic. */
export const freeHoursOnDay = (
  day: string,
  hours: number,
  mechanicIds: string[],
  busy: Map<string, Set<number>>,
  now = new Date(),
): number[] => {
  const free: number[] = []
  for (let hour = OPEN_HOUR; hour + hours <= CLOSE_HOUR; hour++) {
    const start = atBusinessHour(day, hour)
    if (timeProblem(start, hours, now)) continue
    const needed = slotStarts(start, hours).map((d) => d.getTime())
    if (mechanicIds.some((id) => needed.every((t) => !busy.get(id)?.has(t)))) free.push(hour)
  }
  return free
}

export const daysInRange = (from: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => addDays(from, i))
