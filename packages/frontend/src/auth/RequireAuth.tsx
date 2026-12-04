import { Center, Loader } from "@mantine/core"
import { ReactNode } from "react"
import { Navigate } from "react-router-dom"
import { useAuth } from "./AuthProvider"

/** Client-side routing guard for convenience only; the API enforces every permission. */
const RequireAuth = ({ admin = false, children }: { admin?: boolean; children: ReactNode }) => {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <Center h="60vh">
        <Loader aria-label="Loading" />
      </Center>
    )
  }
  if (!user) return <Navigate to="/" replace />
  // A customer on an admin page is unauthorized; an admin on the customer page just goes to their own.
  if (admin && !user.isAdmin) return <Navigate to="/unauthorized" replace />
  if (!admin && user.isAdmin) return <Navigate to="/admin" replace />
  return <>{children}</>
}

export default RequireAuth
