import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach, beforeEach, vi } from "vitest"
import { resetApiMocks } from "./mocks"

beforeEach(resetApiMocks)

afterEach(() => {
  cleanup()
  localStorage.clear()
})

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }),
})
class ResizeObserver {
  observe = () => undefined
  unobserve = () => undefined
  disconnect = () => undefined
}
window.ResizeObserver = ResizeObserver as unknown as typeof window.ResizeObserver
Element.prototype.scrollIntoView = vi.fn()
window.HTMLElement.prototype.scrollIntoView = vi.fn()

vi.mock("../api/client", async (original) => {
  const { mocks } = await import("./mocks")
  return { ...(await original<typeof import("../api/client")>()), api: mocks.api }
})

vi.mock("socket.io-client", async () => {
  const { mocks } = await import("./mocks")
  return {
    io: vi.fn(() => ({
      on: (event: string, handler: (payload: unknown) => void) => {
        mocks.socketHandlers[event] = handler
      },
      io: { on: vi.fn() },
      disconnect: vi.fn(),
    })),
  }
})
