import { mocks } from "./mocks"
import { act, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { HistoryEntry } from "../api/types"
import {
  describeEvent as describeEventRaw,
  describeHistory as describeHistoryRaw,
  isolate,
} from "../realtime/useRealtime"
import { atWorkshopHour, formatDateTime } from "../lib/time"
import { appointment, customer, futureDay } from "./fixtures"
import { renderRoute } from "./utils"

/** The wording without the invisible direction marks around service names. */
const plain = <T extends { title: string; message: string } | null>(note: T): T =>
  note && { ...note, title: note.title.replace(/[⁨⁩]/g, ""), message: note.message.replace(/[⁨⁩]/g, "") }
const describeEvent = (...args: Parameters<typeof describeEventRaw>) => plain(describeEventRaw(...args))
const describeHistory = (...args: Parameters<typeof describeHistoryRaw>) => plain(describeHistoryRaw(...args))

const admin = { id: "u9", email: "admin@example.com", isAdmin: true }

describe("describeEvent", () => {
  const moved = {
    appointment: appointment({ datetime: atWorkshopHour(futureDay, 14) }),
    previousDatetime: atWorkshopHour(futureDay, 10),
    byAdmin: true,
  }

  it("tells customers when the workshop moves or cancels their appointment", () => {
    expect(describeEvent("updated", moved, customer)).toMatchObject({
      title: "Appointment moved",
      message: `Your Brake tuning moved from ${formatDateTime(atWorkshopHour(futureDay, 10))} to ${formatDateTime(
        atWorkshopHour(futureDay, 14),
      )}.`,
    })
    expect(describeEvent("cancelled", moved, customer)?.title).toBe("Appointment cancelled")
  })

  it("stays quiet about the user's own changes", () => {
    expect(describeEvent("updated", { ...moved, byAdmin: false }, customer)).toBeNull()
    expect(describeEvent("updated", moved, admin)).toBeNull()
  })

  it("tells admins about customers' changes and new bookings", () => {
    expect(describeEvent("cancelled", { ...moved, byAdmin: false }, admin)?.title).toBe("Customer cancelled a booking")
    expect(describeEvent("created", { ...moved, byAdmin: false }, admin)?.title).toBe("New booking")
  })
})

describe("live updates", () => {
  beforeEach(() => {
    mocks.api.session.mockResolvedValue(customer)
    mocks.api.alerts.mockResolvedValue([])
  })

  it("refreshes the list and notifies the customer when an admin cancels", async () => {
    mocks.api.myAppointments.mockResolvedValueOnce([appointment()]).mockResolvedValue([])
    renderRoute("/account")
    await screen.findByRole("article", { name: /brake tuning/i })

    await waitFor(() => expect(mocks.socketHandlers["appointment:cancelled"]).toBeDefined())
    act(() => mocks.socketHandlers["appointment:cancelled"]({ appointment: appointment(), byAdmin: true }))

    expect(await screen.findByText("Appointment cancelled")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("article", { name: /brake tuning/i })).toBeNull())
    expect(mocks.api.myAppointments).toHaveBeenCalledTimes(2)
  })
})

describe("notification wording", () => {
  const entry = (over: Partial<HistoryEntry>): HistoryEntry => ({
    id: "h",
    type: "created",
    byAdmin: false,
    service: "Brake tuning",
    datetime: atWorkshopHour(futureDay, 10),
    read: false,
    createdAt: new Date().toISOString(),
    ...over,
  })
  const admin = { id: "u9", email: "admin@example.com", isAdmin: true }

  it("speaks to the customer about their own and the workshop's changes", () => {
    expect(describeHistory(entry({}), customer).title).toBe("You booked Brake tuning")
    expect(describeHistory(entry({ type: "cancelled", byAdmin: true }), customer)).toMatchObject({
      title: "The workshop cancelled your Brake tuning",
      color: "red",
    })
    expect(
      describeHistory(entry({ type: "updated", previousDatetime: atWorkshopHour(futureDay, 9) }), customer).title,
    ).toBe("You rescheduled Brake tuning")
  })

  it("tells the customer when the workshop took the time they were holding", () => {
    expect(describeHistory(entry({ type: "holdTaken", byAdmin: true }), customer)).toMatchObject({
      title: "The workshop needed the time you were holding for Brake tuning",
      message: `${formatDateTime(atWorkshopHour(futureDay, 10))}. Please pick another time.`,
      color: "orange",
    })
  })

  it("names the customer for admins", () => {
    expect(describeHistory(entry({ customerEmail: "bob@example.com", type: "cancelled" }), admin).title).toBe(
      "bob@example.com cancelled Brake tuning",
    )
  })
})

describe("mixed-direction text", () => {
  it("isolates service names so Hebrew names don't scramble English sentences", () => {
    const note = describeHistoryRaw(
      {
        id: "h",
        type: "created",
        byAdmin: false,
        service: "התקנת כידון",
        datetime: atWorkshopHour(futureDay, 10),
        read: false,
        createdAt: new Date().toISOString(),
      },
      customer,
    )
    expect(note.title).toBe(`You booked ${isolate("התקנת כידון")}`)
  })
})
