import {
  ActionIcon,
  Anchor,
  AppShell,
  Container,
  Group,
  Indicator,
  Menu,
  Text,
  Tooltip,
  UnstyledButton,
  useComputedColorScheme,
  useMantineColorScheme,
} from "@mantine/core"
import { IconBell, IconChevronDown, IconLogout, IconMoon, IconSun } from "@tabler/icons-react"
import { useHistory } from "../api/queries"
import { useEffect, useRef } from "react"
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom"
import { useAuth } from "../auth/AuthProvider"
import { trackPageView } from "../lib/analytics"
import { useRealtime } from "../realtime/useRealtime"
import Logo from "./Logo"

const ThemeToggle = () => {
  const { setColorScheme } = useMantineColorScheme()
  const scheme = useComputedColorScheme("light")
  const label = scheme === "dark" ? "Switch to light mode" : "Switch to dark mode"
  return (
    <Tooltip label={label}>
      <ActionIcon
        variant="subtle"
        color="gray.0"
        size="lg"
        aria-label={label}
        onClick={() => setColorScheme(scheme === "dark" ? "light" : "dark")}
      >
        {scheme === "dark" ? <IconSun size={18} aria-hidden /> : <IconMoon size={18} aria-hidden />}
      </ActionIcon>
    </Tooltip>
  )
}

/** Pulsing dot while live updates are connected. */
const LiveStatus = ({ connected }: { connected: boolean }) => (
  <Tooltip
    label={connected ? "Changes show up instantly" : "Reconnecting… changes will appear when the connection is back"}
  >
    <Group
      gap={6}
      wrap="nowrap"
      className="live-status"
      role="status"
      aria-label={connected ? "Live updates on" : "Reconnecting"}
    >
      <span className={connected ? "live-dot" : "live-dot live-dot--off"} aria-hidden />
      <Text size="xs" fw={600} c="gray.4" visibleFrom="xs">
        {connected ? "Live" : "Reconnecting"}
      </Text>
    </Group>
  </Tooltip>
)

const AlertsBell = () => {
  const { pathname } = useLocation()
  const unread = useHistory().data?.unread ?? 0
  const label = unread > 0 ? `Notifications, ${unread} new` : "Notifications"
  return (
    <Tooltip label={label}>
      <Indicator
        label={unread}
        size={16}
        color="ctc"
        disabled={unread === 0}
        offset={4}
        className={unread > 0 ? "bell-ring" : undefined}
      >
        <ActionIcon
          component={Link}
          to={`${pathname}?tab=alerts`}
          variant="subtle"
          color="gray.0"
          size="lg"
          aria-label={label}
        >
          <IconBell size={18} aria-hidden />
        </ActionIcon>
      </Indicator>
    </Tooltip>
  )
}

const Layout = () => {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const connected = useRealtime(user)

  useEffect(() => {
    trackPageView(pathname)
    mainRef.current?.focus({ preventScroll: true })
  }, [pathname])

  const signOut = async () => {
    await logout()
    navigate("/")
  }

  return (
    <AppShell header={{ height: 64 }} padding={0}>
      <Anchor href="#main" className="skip-link">
        Skip to content
      </Anchor>
      <AppShell.Header className="site-header">
        <Container size="xl" h="100%">
          <Group h="100%" justify="space-between" wrap="nowrap">
            <Anchor component={Link} to="/" underline="never" c="inherit" aria-label="CTC service booking: home">
              <Logo />
            </Anchor>
            <Group gap="sm" wrap="nowrap">
              {user && <LiveStatus connected={connected} />}
              {user && <AlertsBell />}
              <ThemeToggle />
              {user && (
                <Menu position="bottom-end" width={220}>
                  <Menu.Target>
                    <UnstyledButton aria-label="Account menu">
                      <Group gap={6} wrap="nowrap">
                        <Text size="sm" fw={500} visibleFrom="sm" maw={220} truncate c="white">
                          {user.email}
                        </Text>
                        <IconChevronDown size={16} aria-hidden color="white" />
                      </Group>
                    </UnstyledButton>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Label>{user.isAdmin ? "Workshop admin" : "Customer"}</Menu.Label>
                    <Menu.Item leftSection={<IconLogout size={16} aria-hidden />} onClick={signOut}>
                      Sign out
                    </Menu.Item>
                  </Menu.Dropdown>
                </Menu>
              )}
            </Group>
          </Group>
        </Container>
      </AppShell.Header>
      <AppShell.Main id="main" ref={mainRef} tabIndex={-1} style={{ outline: "none" }}>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  )
}

export default Layout
