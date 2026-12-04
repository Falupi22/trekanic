import { mocks } from "./mocks"
import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import dayjs from "dayjs"
import { atWorkshopHour } from "../lib/time"
import { appointment, categories, customer, futureDay } from "./fixtures"
import { axeViolations, renderRoute } from "./utils"

const dayLabel = () => dayjs(futureDay).format("dddd, D MMMM YYYY")

beforeEach(() => {
  mocks.api.session.mockResolvedValue(customer)
  mocks.api.myAppointments.mockResolvedValue([appointment()])
  mocks.api.alerts.mockResolvedValue([{ id: "n1", date: "2026-12-01T00:00:00Z", title: "Closed on holidays" }])
  mocks.api.issues.mockResolvedValue(categories)
  mocks.api.availability.mockResolvedValue({ [futureDay]: [9, 10, 11] })
})

describe("customer appointments", () => {
  it("lists upcoming appointments with no accessibility violations", async () => {
    renderRoute("/account")
    expect(await screen.findByRole("article", { name: /brake tuning/i })).toBeInTheDocument()
    expect(screen.getByText(/Next: Brake tuning/)).toBeInTheDocument()
    expect(screen.getByText("Closed on holidays")).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it("asks for confirmation before cancelling", async () => {
    const user = userEvent.setup()
    mocks.api.cancelAppointment.mockResolvedValue(undefined)
    renderRoute("/account")
    await user.click(await screen.findByRole("button", { name: "Cancel" }))
    const dialog = await screen.findByRole("dialog", { name: /cancel this appointment/i })
    await user.click(within(dialog).getByRole("button", { name: "Keep it" }))
    expect(mocks.api.cancelAppointment).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Cancel" }))
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel appointment" }))
    await waitFor(() => expect(mocks.api.cancelAppointment).toHaveBeenCalledWith("a1"))
  })

  it("books the chosen free slot exactly once, with an idempotency key", async () => {
    const user = userEvent.setup()
    mocks.api.myAppointments.mockResolvedValue([])
    let resolve!: (value: unknown) => void
    mocks.api.createAppointment.mockReturnValue(new Promise((r) => (resolve = r)))
    renderRoute("/account")

    await user.click(await screen.findByRole("button", { name: "Book appointment" }))
    const dialog = await screen.findByRole("dialog", { name: "Book an appointment" })
    await user.click(within(dialog).getByRole("textbox", { name: /service/i }))
    await user.click(await screen.findByRole("option", { name: /brake tuning/i }))
    await user.type(within(dialog).getByLabelText(/catalog number/i), "1234")
    await user.type(within(dialog).getByLabelText(/what's the problem/i), "Squeaks")

    await waitFor(() => expect(mocks.api.availability).toHaveBeenCalled())
    await user.click(await within(dialog).findByRole("button", { name: dayLabel() }))
    await user.click(within(dialog).getByRole("radio", { name: "10:00" }))
    // Picking a time holds it for 5 minutes, with a visible countdown.
    expect(mocks.api.holdSlot).toHaveBeenCalledWith({ issue: "i1", datetime: atWorkshopHour(futureDay, 10) })
    expect(await within(dialog).findByText(/holding/i)).toHaveTextContent(/10:00.*\(4:5\d left\)|10:00.*\(5:00 left\)/)

    const submit = within(dialog).getByRole("button", { name: "Book appointment" })
    await user.click(submit)
    await user.click(submit)
    await act(async () => resolve(appointment()))

    expect(mocks.api.createAppointment).toHaveBeenCalledTimes(1)
    const [input, key] = mocks.api.createAppointment.mock.calls[0]
    expect(input).toEqual({
      issue: "i1",
      description: "Squeaks",
      catalogNumber: 1234,
      datetime: atWorkshopHour(futureDay, 10),
      holdId: "hold-1",
    })
    expect(key).toMatch(/\w{8,}/)
  })

  it("only offers days and hours the server says are free", async () => {
    const user = userEvent.setup()
    renderRoute("/account")
    await user.click(await screen.findByRole("button", { name: "Book appointment" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("textbox", { name: /service/i }))
    await user.click(await screen.findByRole("option", { name: /brake tuning/i }))
    await waitFor(() => expect(mocks.api.availability).toHaveBeenCalledWith(expect.objectContaining({ issue: "i1" })))
    await user.click(await within(dialog).findByRole("button", { name: dayLabel() }))
    expect(
      within(dialog)
        .getAllByRole("radio")
        .map((r) => r.getAttribute("value")),
    ).toEqual(["9", "10", "11"])
  })

  it("releases the held time when the form is closed without booking", async () => {
    const user = userEvent.setup()
    renderRoute("/account")
    await user.click(await screen.findByRole("button", { name: "Book appointment" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("textbox", { name: /service/i }))
    await user.click(await screen.findByRole("option", { name: /brake tuning/i }))
    await user.click(await within(dialog).findByRole("button", { name: dayLabel() }))
    await user.click(within(dialog).getByRole("radio", { name: "11:00" }))
    await within(dialog).findByText(/holding/i)
    await user.click(within(dialog).getByRole("button", { name: "Back" }))
    await waitFor(() => expect(mocks.api.releaseHold).toHaveBeenCalledWith("hold-1"))
  })

  it("tells the customer, live, when the workshop books the time they are holding", async () => {
    const user = userEvent.setup()
    renderRoute("/account")
    await user.click(await screen.findByRole("button", { name: "Book appointment" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("textbox", { name: /service/i }))
    await user.click(await screen.findByRole("option", { name: /brake tuning/i }))
    await user.click(await within(dialog).findByRole("button", { name: dayLabel() }))
    await user.click(within(dialog).getByRole("radio", { name: "11:00" }))
    await within(dialog).findByText(/holding/i)

    await waitFor(() => expect(mocks.socketHandlers["hold:taken"]).toBeDefined())
    act(() => mocks.socketHandlers["hold:taken"]({ holdId: "hold-1", datetime: atWorkshopHour(futureDay, 11) }))

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/workshop needed the time you were holding/i)
    expect(within(dialog).queryByText(/holding 11:00/i)).toBeNull()
    expect(within(dialog).getByRole("radio", { name: "11:00" })).not.toBeChecked()
    expect(await screen.findByText("Your held time was taken")).toBeInTheDocument()
  })

  it("ignores a taken hold that isn't the one this form holds", async () => {
    const user = userEvent.setup()
    renderRoute("/account")
    await user.click(await screen.findByRole("button", { name: "Book appointment" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("textbox", { name: /service/i }))
    await user.click(await screen.findByRole("option", { name: /brake tuning/i }))
    await user.click(await within(dialog).findByRole("button", { name: dayLabel() }))
    await user.click(within(dialog).getByRole("radio", { name: "11:00" }))
    await within(dialog).findByText(/holding/i)
    await waitFor(() => expect(mocks.socketHandlers["hold:taken"]).toBeDefined())
    act(() => mocks.socketHandlers["hold:taken"]({ holdId: "some-old-hold", datetime: atWorkshopHour(futureDay, 9) }))
    expect(within(dialog).getByText(/holding/i)).toBeInTheDocument()
    expect(within(dialog).getByRole("radio", { name: "11:00" })).toBeChecked()
  })

  it("tells the user when someone else is holding the time they picked", async () => {
    const { ApiError } = await import("../api/client")
    mocks.api.holdSlot.mockRejectedValue(new ApiError(409, "Someone else just picked that time."))
    const user = userEvent.setup()
    renderRoute("/account")
    await user.click(await screen.findByRole("button", { name: "Book appointment" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("textbox", { name: /service/i }))
    await user.click(await screen.findByRole("option", { name: /brake tuning/i }))
    await user.click(await within(dialog).findByRole("button", { name: dayLabel() }))
    await user.click(within(dialog).getByRole("radio", { name: "10:00" }))
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(/someone just booked/i)
    expect(within(dialog).getByRole("radio", { name: "10:00" })).not.toBeChecked()
  })

  it("greets the user and shows their notifications, marking them read", async () => {
    mocks.api.history.mockResolvedValue({
      unread: 1,
      items: [
        {
          id: "h1",
          type: "updated",
          byAdmin: true,
          service: "Brake tuning",
          datetime: atWorkshopHour(futureDay, 14),
          previousDatetime: atWorkshopHour(futureDay, 10),
          read: false,
          createdAt: new Date().toISOString(),
        },
      ],
    })
    const user = userEvent.setup()
    renderRoute("/account")
    const banner = await screen.findByRole("region", { name: "Your account" })
    expect(within(banner).getByText("Customer")).toBeInTheDocument()
    expect(await screen.findByRole("link", { name: "Notifications, 1 new" })).toBeInTheDocument()

    await user.click(screen.getByRole("tab", { name: /notifications/i }))
    expect(await screen.findByText(/The workshop moved your .?Brake tuning/)).toBeInTheDocument()
    expect(screen.getByText(/10:00 → .*14:00/)).toBeInTheDocument()
    await waitFor(() => expect(mocks.api.markHistoryRead).toHaveBeenCalled(), { timeout: 4000 })
    expect(await axeViolations()).toEqual([])
  })
})
