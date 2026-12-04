import { vi } from "vitest"

/** Shared mock state for the API client and the socket (registered in setup.ts). */
export const mocks = {
  api: {
    login: vi.fn(),
    logout: vi.fn(),
    session: vi.fn(),
    issues: vi.fn(),
    alerts: vi.fn(),
    myAppointments: vi.fn(),
    availability: vi.fn(),
    createAppointment: vi.fn(),
    updateAppointment: vi.fn(),
    cancelAppointment: vi.fn(),
    adminAppointments: vi.fn(),
    mechanics: vi.fn(),
    holdSlot: vi.fn(),
    releaseHold: vi.fn(),
    history: vi.fn(),
    markHistoryRead: vi.fn(),
  },
  socketHandlers: {} as Record<string, (payload: unknown) => void>,
}

/** Clears every API mock and restores defaults for endpoints most tests don't care about. */
export const resetApiMocks = () => {
  Object.values(mocks.api).forEach((fn) => fn.mockReset())
  mocks.api.history.mockResolvedValue({ items: [], unread: 0 })
  mocks.api.markHistoryRead.mockResolvedValue(undefined)
  mocks.api.holdSlot.mockImplementation(async ({ datetime }: { datetime: string }) => ({
    id: "hold-1",
    datetime,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  }))
  mocks.api.releaseHold.mockResolvedValue(undefined)
}
