/**
 * Google Analytics 4 (free), opt-in only:
 *  - disabled unless VITE_GA_MEASUREMENT_ID is set, never on localhost
 *  - loads only after the visitor accepts the consent banner; declining or withdrawing stops it
 *  - sends route paths and event names only (no ids, emails or other personal data)
 */
declare global {
  interface Window {
    dataLayer: unknown[]
    gtag?: (...args: unknown[]) => void
    [key: `ga-disable-${string}`]: boolean
  }
}

const CONSENT_KEY = "analytics-consent"
export type Consent = "granted" | "denied"

export const measurementId = (): string | null => {
  const id = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined
  const local = ["localhost", "127.0.0.1"].includes(window.location.hostname)
  return id && /^G-[A-Z0-9]+$/.test(id) && !local ? id : null
}

export const getConsent = (): Consent | null => {
  const value = localStorage.getItem(CONSENT_KEY)
  return value === "granted" || value === "denied" ? value : null
}

const load = (id: string) => {
  window[`ga-disable-${id}`] = false
  if (window.gtag) return
  const script = document.createElement("script")
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`
  document.head.appendChild(script)
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments)
  }
  window.gtag("js", new Date())
  window.gtag("config", id, { send_page_view: false, anonymize_ip: true })
}

export const setConsent = (consent: Consent, id = measurementId()) => {
  localStorage.setItem(CONSENT_KEY, consent)
  if (!id) return
  if (consent === "granted") {
    load(id)
    return
  }
  window[`ga-disable-${id}`] = true // stops gtag immediately
  for (const cookie of document.cookie.split(";")) {
    const name = cookie.split("=")[0].trim()
    if (name.startsWith("_ga"))
      document.cookie = `${name}=; Max-Age=0; path=/; domain=${window.location.hostname.replace(/^www\./, "")}`
  }
}

/** Call once at start-up: resumes analytics for visitors who already opted in. */
export const initAnalytics = () => {
  const id = measurementId()
  if (id && getConsent() === "granted") load(id)
}

const enabled = () => Boolean(window.gtag) && getConsent() === "granted"
export const trackPageView = (path: string) =>
  enabled() && window.gtag?.("event", "page_view", { page_path: path, page_title: document.title })
export const trackEvent = (name: string) => enabled() && window.gtag?.("event", name)
