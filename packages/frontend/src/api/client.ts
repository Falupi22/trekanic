import {
  Alert,
  Appointment,
  AppointmentInput,
  Availability,
  History,
  Hold,
  IssueCategory,
  Mechanic,
  User,
} from "./types"

export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:8765").replace(
  /\/$/,
  "",
)

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

const request = async <T>(
  path: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> => {
  const response = await fetch(`${API_URL}${path}`, {
    method: init.method ?? "GET",
    credentials: "include", // session cookie
    headers: {
      "X-Requested-With": "XMLHttpRequest", // required by the API's CSRF guard
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  })
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({ error: undefined }))
    throw new ApiError(response.status, error ?? "Something went wrong. Please try again.")
  }
  return response.status === 204 ? (undefined as T) : response.json()
}

const qs = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)]),
  ).toString()

export const api = {
  login: (email: string, password: string) => request<User>("/login", { method: "POST", body: { email, password } }),
  logout: () => request<void>("/logout", { method: "POST" }),
  session: () => request<User>("/session"),
  issues: () => request<IssueCategory[]>("/issues"),
  alerts: () => request<Alert[]>("/alerts"),
  myAppointments: () => request<Appointment[]>("/appointments"),
  availability: (params: { from: string; days: number; issue: string; exclude?: string }) =>
    request<Availability>(`/appointments/availability?${qs(params)}`),
  /** `idempotencyKey` makes double-clicks and retries safe: the server books once. */
  createAppointment: (input: AppointmentInput, idempotencyKey: string) =>
    request<Appointment>("/appointments", {
      method: "POST",
      body: input,
      headers: { "Idempotency-Key": idempotencyKey },
    }),
  updateAppointment: (id: string, input: Partial<AppointmentInput>) =>
    request<Appointment>(`/appointments/${encodeURIComponent(id)}`, { method: "PATCH", body: input }),
  cancelAppointment: (id: string) => request<void>(`/appointments/${encodeURIComponent(id)}`, { method: "DELETE" }),
  adminAppointments: (from: string, to: string) => request<Appointment[]>(`/admin/appointments?${qs({ from, to })}`),
  mechanics: () => request<Mechanic[]>("/admin/mechanics"),
  /** Keeps a time for this user for a few minutes (picking another time replaces it). */
  holdSlot: (input: { issue: string; datetime: string }) =>
    request<Hold>("/appointments/holds", { method: "POST", body: input }),
  releaseHold: (id: string) => request<void>(`/appointments/holds/${encodeURIComponent(id)}`, { method: "DELETE" }),
  history: () => request<History>("/notifications"),
  markHistoryRead: () => request<void>("/notifications/read", { method: "POST" }),
}
