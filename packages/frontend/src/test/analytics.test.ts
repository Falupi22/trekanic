import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

describe("analytics consent", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST123")
    Object.defineProperty(window, "location", {
      value: { hostname: "trekanic.example", href: "https://trekanic.example/" },
      writable: true,
    })
    delete window.gtag
    document.head.innerHTML = ""
  })
  afterEach(() => vi.unstubAllEnvs())

  const gaScripts = () => document.head.querySelectorAll('script[src*="googletagmanager"]').length

  it("loads nothing until the visitor opts in", async () => {
    const { initAnalytics, trackPageView } = await import("../lib/analytics")
    initAnalytics()
    trackPageView("/account")
    expect(gaScripts()).toBe(0)
    expect(window.gtag).toBeUndefined()
  })

  it("loads after consent and stops on withdrawal", async () => {
    const { setConsent, trackEvent } = await import("../lib/analytics")
    setConsent("granted")
    expect(gaScripts()).toBe(1)
    window.dataLayer.length = 0
    trackEvent("login")
    expect(window.dataLayer).toHaveLength(1)

    setConsent("denied")
    expect(window["ga-disable-G-TEST123"]).toBe(true)
    trackEvent("login")
    expect(window.dataLayer).toHaveLength(1)
  })

  it("is disabled on localhost", async () => {
    window.location.hostname = "localhost"
    const { measurementId } = await import("../lib/analytics")
    expect(measurementId()).toBeNull()
  })
})
