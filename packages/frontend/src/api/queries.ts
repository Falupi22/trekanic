import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "./client"
import { AppointmentInput } from "./types"

export const keys = {
  session: ["session"] as const,
  issues: ["issues"] as const,
  alerts: ["alerts"] as const,
  mine: ["appointments", "mine"] as const,
  admin: (from: string, to: string) => ["appointments", "admin", from, to] as const,
  availability: (from: string, issue: string, exclude?: string) => ["availability", from, issue, exclude] as const,
  mechanics: ["mechanics"] as const,
  history: ["history"] as const,
}

export const useIssues = () => useQuery({ queryKey: keys.issues, queryFn: api.issues, staleTime: 60 * 60 * 1000 })
export const useAlerts = () => useQuery({ queryKey: keys.alerts, queryFn: api.alerts })
export const useMyAppointments = () => useQuery({ queryKey: keys.mine, queryFn: api.myAppointments })
export const useHistory = (enabled = true) => useQuery({ queryKey: keys.history, queryFn: api.history, enabled })
export const useMarkHistoryRead = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.markHistoryRead(),
    onSettled: () => client.invalidateQueries({ queryKey: keys.history }),
  })
}
export const useMechanics = (enabled: boolean) =>
  useQuery({ queryKey: keys.mechanics, queryFn: api.mechanics, enabled })
export const useAdminAppointments = (from: string, to: string) =>
  useQuery({
    queryKey: keys.admin(from, to),
    queryFn: () => api.adminAppointments(from, to),
    enabled: Boolean(from && to),
  })

export const useAvailability = (from: string, issue: string | null, exclude?: string) =>
  useQuery({
    queryKey: keys.availability(from, issue ?? "", exclude),
    queryFn: () => api.availability({ from, days: 42, issue: issue ?? "", exclude }),
    enabled: Boolean(issue),
  })

/** After any change, refetch every appointment list and availability (sockets do the same for other users' changes). */
const useInvalidateAppointments = () => {
  const client = useQueryClient()
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["appointments"] }),
      client.invalidateQueries({ queryKey: ["availability"] }),
    ])
}

export const useSaveAppointment = () => {
  const invalidate = useInvalidateAppointments()
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input, idempotencyKey }: { id?: string; input: AppointmentInput; idempotencyKey: string }) =>
      id ? api.updateAppointment(id, input) : api.createAppointment(input, idempotencyKey),
    onSettled: () => Promise.all([invalidate(), client.invalidateQueries({ queryKey: keys.history })]),
  })
}

export const useCancelAppointment = () => {
  const invalidate = useInvalidateAppointments()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.cancelAppointment(id),
    onSettled: () => Promise.all([invalidate(), client.invalidateQueries({ queryKey: keys.history })]),
  })
}
