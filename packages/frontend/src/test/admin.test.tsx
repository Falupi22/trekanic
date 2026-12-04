import { mocks } from "./mocks"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { appointment, categories, futureDay } from "./fixtures"
import { axeViolations, renderRoute } from "./utils"

const admin = { id: "u9", email: "admin@example.com", isAdmin: true }

beforeEach(() => {
  mocks.api.session.mockResolvedValue(admin)
  mocks.api.mechanics.mockResolvedValue([
    { id: "m1", fullName: "Dana" },
    { id: "m2", fullName: "Omer" },
  ])
  mocks.api.adminAppointments.mockResolvedValue([appointment({ customerEmail: "bob@example.com" })])
  mocks.api.issues.mockResolvedValue(categories)
  mocks.api.availability.mockResolvedValue({ [futureDay]: [9, 10] })
})

describe("admin schedule", () => {
  it("shows customers the unauthorized page on the admin page", async () => {
    mocks.api.session.mockResolvedValue({ ...admin, isAdmin: false })
    mocks.api.myAppointments.mockResolvedValue([])
    mocks.api.alerts.mockResolvedValue([])
    const { router } = renderRoute("/admin")
    await waitFor(() => expect(router.state.location.pathname).toBe("/unauthorized"))
    expect(await screen.findByText("You don't have permission to view this page.")).toBeInTheDocument()
  })

  it("loads the visible week and shows a filter per mechanic", async () => {
    renderRoute("/admin")
    expect(await screen.findByRole("heading", { name: "Workshop schedule" }, { timeout: 15000 })).toBeInTheDocument()
    await waitFor(() => expect(mocks.api.adminAppointments).toHaveBeenCalled())
    const [from, to] = mocks.api.adminAppointments.mock.calls[0]
    expect(new Date(to).getTime() - new Date(from).getTime()).toBeLessThanOrEqual(7 * 24 * 3600 * 1000)
    const filters = screen.getByRole("group", { name: "Show mechanics" })
    expect(within(filters).getByRole("checkbox", { name: "Dana" })).toBeChecked()
    expect(within(filters).getByRole("checkbox", { name: "Omer" })).toBeChecked()
  })

  it("the edit dialog lets admins pick a mechanic and has no accessibility violations", async () => {
    const { default: BookingModal } = await import("../components/BookingModal")
    const { render } = await import("@testing-library/react")
    const { providers } = await import("./utils")
    render(providers(<BookingModal opened admin appointment={appointment()} onClose={vi.fn()} />))
    const dialog = await screen.findByRole("dialog", { name: "Reschedule appointment" })
    await within(dialog).findByRole("radio", { name: "10:00" })
    expect(within(dialog).getByRole("radio", { name: "10:00" })).toBeChecked()
    await userEvent.click(within(dialog).getByRole("textbox", { name: /mechanic/i }))
    expect(await screen.findByRole("option", { name: "Omer" })).toBeInTheDocument()
    expect(await axeViolations({ isolated: true })).toEqual([])
  })
})
