import { formatInTimeZone, fromZonedTime } from "date-fns-tz"
import { Config } from "../config"

/** "YYYY-MM-DD" of the instant, in the workshop's time zone. */
export const businessDate = (date: Date): string => formatInTimeZone(date, Config.timeZone, "yyyy-MM-dd")

/** Hour (0-23) of the instant, in the workshop's time zone. */
export const businessHour = (date: Date): number => Number(formatInTimeZone(date, Config.timeZone, "H"))

export const isWholeHour = (date: Date): boolean => formatInTimeZone(date, Config.timeZone, "mm:ss.SSS") === "00:00.000"

/** The instant at which `hour`:00 starts on `day` ("YYYY-MM-DD") in the workshop's time zone. */
export const atBusinessHour = (day: string, hour: number): Date =>
  fromZonedTime(`${day}T${String(hour).padStart(2, "0")}:00:00`, Config.timeZone)

/** 0 = Sunday … 6 = Saturday, for a "YYYY-MM-DD" calendar day. */
export const dayOfWeek = (day: string): number => new Date(`${day}T12:00:00Z`).getUTCDay()

export const addDays = (day: string, days: number): string => {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const HOUR_MS = 60 * 60 * 1000
