import { mocks } from "./mocks"
import { ApiError } from "../api/client"
import { screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { SITE } from "../legal/site"
import { axeViolations, renderRoute } from "./utils"

beforeEach(() => {
  mocks.api.session.mockRejectedValue(new ApiError(401, "Please sign in"))
})

describe("legal pages", () => {
  it.each([
    ["/privacy", "Privacy Policy"],
    ["/accessibility", "Accessibility Statement"],
  ])("%s is reachable, accessible and names the operator", async (path, title) => {
    renderRoute(path)
    expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: SITE.contactEmail })[0]).toHaveAttribute(
      "href",
      `mailto:${SITE.contactEmail}`,
    )
    expect(document.body.textContent).toContain(SITE.operator)
    expect(await axeViolations()).toEqual([])
  })

  it("links the policies from the footer and the sign-in page", async () => {
    renderRoute("/")
    await screen.findByRole("button", { name: "Sign in" })
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy")
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy")
    expect(screen.getByRole("link", { name: "Accessibility" })).toHaveAttribute("href", "/accessibility")
  })
})
