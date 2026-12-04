import dayjs from "dayjs"
import timezone from "dayjs/plugin/timezone"
import utc from "dayjs/plugin/utc"

dayjs.extend(utc)
dayjs.extend(timezone)

/** All times are shown in the workshop's time zone, wherever the visitor is. */
export const TIME_ZONE = (import.meta.env.VITE_TIME_ZONE as string | undefined) ?? "Asia/Jerusalem"

export const inWorkshop = (iso: string | Date) => dayjs(iso).tz(TIME_ZONE)
export const formatDate = (iso: string) => inWorkshop(iso).format("ddd, D MMM YYYY")
export const formatTime = (iso: string) => inWorkshop(iso).format("HH:mm")
export const formatDateTime = (iso: string) => `${formatDate(iso)} · ${formatTime(iso)}`
export const workshopDay = (iso: string | Date) => inWorkshop(iso).format("YYYY-MM-DD")
/** ISO instant for `hour`:00 on `day` (YYYY-MM-DD) in the workshop's time zone. */
export const atWorkshopHour = (day: string, hour: number) =>
  dayjs.tz(`${day} ${String(hour).padStart(2, "0")}:00`, TIME_ZONE).toISOString()
export const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`
export const isUpcoming = (iso: string) => new Date(iso).getTime() > Date.now()
