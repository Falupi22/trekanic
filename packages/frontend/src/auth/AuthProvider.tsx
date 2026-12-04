import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createContext, ReactNode, useContext, useMemo } from "react"
import { api, ApiError } from "../api/client"
import { keys } from "../api/queries"
import { User } from "../api/types"

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<User>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const client = useQueryClient()
  const session = useQuery({
    queryKey: keys.session,
    queryFn: () =>
      api
        .session()
        .catch((error) => (error instanceof ApiError && error.status === 401 ? null : Promise.reject(error))),
    retry: false,
    staleTime: Infinity,
  })

  const login = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) => api.login(email, password),
    onSuccess: (user) => client.setQueryData(keys.session, user),
  })

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session.data ?? null,
      loading: session.isPending,
      login: (email, password) => login.mutateAsync({ email, password }),
      logout: async () => {
        await api.logout().catch(() => undefined)
        client.clear() // drop every cached appointment of the previous user
        client.setQueryData(keys.session, null)
      },
    }),
    [session.data, session.isPending, login, client],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used inside AuthProvider")
  return context
}
