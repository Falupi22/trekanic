import { mocks } from "./mocks"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { ApiError } from "../api/client"
import { axeViolations, renderRoute } from "./utils"
import { customer } from "./fixtures"

beforeEach(() => {
  mocks.api.session.mockRejectedValue(new ApiError(401, "Please sign in"))
  mocks.api.myAppointments.mockResolvedValue([])
  mocks.api.alerts.mockResolvedValue([])
})

describe("login page", () => {
  it("is accessible and indexable", async () => {
    renderRoute("/")
    await screen.findByRole("heading", { name: /book your bike service/i })
    expect(await axeViolations()).toEqual([])
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute("content", "index, follow")
  })

  it("validates inline before calling the API", async () => {
    const user = userEvent.setup()
    renderRoute("/")
    await user.click(await screen.findByRole("button", { name: "Sign in" }))
    expect(screen.getByText("Enter a valid email address")).toBeInTheDocument()
    expect(screen.getByText("Enter your password")).toBeInTheDocument()
    expect(mocks.api.login).not.toHaveBeenCalled()
  })

  it("shows a clear error for wrong credentials", async () => {
    const user = userEvent.setup()
    mocks.api.login.mockRejectedValue(new ApiError(401, "Wrong email or password"))
    renderRoute("/")
    await user.type(await screen.findByLabelText(/email/i), "bob@example.com")
    await user.type(screen.getByLabelText(/^password/i), "nope")
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong email or password.")
  })

  it("signs in once (no duplicate requests) and goes to the customer's appointments", async () => {
    const user = userEvent.setup()
    let resolve!: (value: unknown) => void
    mocks.api.login.mockReturnValue(new Promise((r) => (resolve = r)))
    const { router } = renderRoute("/")
    await user.type(await screen.findByLabelText(/email/i), "bob@example.com")
    await user.type(screen.getByLabelText(/^password/i), "bob-password")
    const button = screen.getByRole("button", { name: "Sign in" })
    await user.click(button)
    await user.click(button)
    resolve(customer)
    await waitFor(() => expect(router.state.location.pathname).toBe("/account"))
    expect(mocks.api.login).toHaveBeenCalledTimes(1)
  })

  it("keeps signed-out visitors away from private pages", async () => {
    const { router } = renderRoute("/admin")
    await waitFor(() => expect(router.state.location.pathname).toBe("/"))
  })
})
