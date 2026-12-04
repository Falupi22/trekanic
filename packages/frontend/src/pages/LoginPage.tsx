import { Alert, Anchor, Box, Button, Card, Center, PasswordInput, Stack, Text, TextInput, Title } from "@mantine/core"
import { IconAlertCircle } from "@tabler/icons-react"
import { FormEvent, useState } from "react"
import { Link, Navigate } from "react-router-dom"
import { ApiError } from "../api/client"
import { useAuth } from "../auth/AuthProvider"
import { trackEvent } from "../lib/analytics"
import { usePageMeta } from "../lib/usePageMeta"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const LoginPage = () => {
  usePageMeta("Trekanic", {
    description: "Book, reschedule or cancel your bike workshop appointment online in seconds.",
    index: true,
  })
  const { user, login } = useAuth()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (user) return <Navigate to={user.isAdmin ? "/admin" : "/account"} replace />

  const emailError = submitted && !EMAIL.test(email) ? "Enter a valid email address" : null
  const passwordError = submitted && !password ? "Enter your password" : null

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    if (!EMAIL.test(email) || !password || pending) return
    setPending(true)
    setError(null)
    try {
      await login(email.trim(), password)
      trackEvent("login")
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "Wrong email or password." : (err as Error).message)
    } finally {
      setPending(false)
    }
  }

  return (
    <Center mih="calc(100vh - 64px)" p="md" className="login-bg">
      <Stack w="100%" maw={420} gap="lg">
        <Box ta="center">
          <Title order={1} fw={800}>
            Book your bike service at CTC
          </Title>
          <Text c="dimmed" mt={6}>
            Live availability. Reschedule or cancel any time.
          </Text>
        </Box>
        <Card withBorder radius="lg" padding="xl" shadow="sm">
          <form onSubmit={submit} noValidate aria-describedby={error ? "login-error" : undefined}>
            <Stack>
              {error && (
                <Alert id="login-error" color="red" icon={<IconAlertCircle size={18} />} role="alert">
                  {error}
                </Alert>
              )}
              <TextInput
                label="Email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.currentTarget.value)}
                error={emailError}
                required
              />
              <PasswordInput
                label="Password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                error={passwordError}
                required
                visibilityToggleButtonProps={{ "aria-label": "Show or hide password" }}
              />
              <Button type="submit" size="md" loading={pending} fullWidth>
                Sign in
              </Button>
            </Stack>
          </form>
        </Card>
        <Text ta="center" size="sm">
          New customer?{" "}
          <Anchor href="https://www.ctc.co.il/" target="_blank" rel="noopener noreferrer">
            Sign up at the workshop
          </Anchor>
        </Text>
        <Text ta="center" size="sm" c="dimmed">
          Forgot your password? Ask the workshop to reset it.
        </Text>
        <Text ta="center" size="xs" c="dimmed">
          By signing in you agree to the use of your data as described in the{" "}
          <Anchor component={Link} to="/privacy" size="xs">
            Privacy Policy
          </Anchor>
          .
        </Text>
      </Stack>
    </Center>
  )
}

export default LoginPage
