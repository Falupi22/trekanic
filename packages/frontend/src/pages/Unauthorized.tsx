import { Button, Center, Stack, Text, Title } from "@mantine/core"
import { Link } from "react-router-dom"
import { useAuth } from "../auth/AuthProvider"
import { usePageMeta } from "../lib/usePageMeta"

/** Shown when a signed-in user opens a page their role can't use (e.g. a customer opening /admin). */
const Unauthorized = () => {
  usePageMeta("Unauthorized")
  const { user } = useAuth()
  const home = user ? (user.isAdmin ? "/admin" : "/account") : "/"
  return (
    <Center mih="60vh">
      <Stack align="center">
        <Title order={1}>401</Title>
        <Text>You don't have permission to view this page.</Text>
        <Button component={Link} to={home}>
          {user ? "Back to my page" : "Sign in"}
        </Button>
      </Stack>
    </Center>
  )
}

export default Unauthorized
