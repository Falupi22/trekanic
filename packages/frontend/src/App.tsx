import { Anchor, Container, Group, Text } from "@mantine/core"
import { lazy, Suspense } from "react"
import { createBrowserRouter, Link, RouterProvider } from "react-router-dom"
import RequireAuth from "./auth/RequireAuth"
import { ConsentBanner, CookieSettingsLink } from "./components/ConsentBanner"
import Layout from "./components/Layout"
import AccessibilityPage from "./legal/AccessibilityPage"
import PrivacyPage from "./legal/PrivacyPage"
import AccountPage from "./pages/AccountPage"
import LoginPage from "./pages/LoginPage"
import NotFound from "./pages/NotFound"
import Unauthorized from "./pages/Unauthorized"

// The calendar is large and only admins need it.
const AdminPage = lazy(() => import("./pages/AdminPage"))

const Shell = () => (
  <>
    <Layout />
    <Container size="xl" py="md" component="footer">
      <Group justify="space-between">
        <Text size="xs" c="dimmed">
          © CTC · Service booking by Trekanic
        </Text>
        <Group gap="md">
          <Anchor component={Link} to="/privacy" size="xs" c="dimmed">
            Privacy
          </Anchor>
          <Anchor component={Link} to="/accessibility" size="xs" c="dimmed">
            Accessibility
          </Anchor>
          <CookieSettingsLink />
        </Group>
      </Group>
    </Container>
    <ConsentBanner />
  </>
)

export const routes = [
  {
    element: <Shell />,
    children: [
      { path: "/", element: <LoginPage /> },
      { path: "/login", element: <LoginPage /> },
      {
        path: "/account",
        element: (
          <RequireAuth>
            <AccountPage />
          </RequireAuth>
        ),
      },
      {
        path: "/admin",
        element: (
          <RequireAuth admin>
            <Suspense fallback={null}>
              <AdminPage />
            </Suspense>
          </RequireAuth>
        ),
      },
      { path: "/privacy", element: <PrivacyPage /> },
      { path: "/accessibility", element: <AccessibilityPage /> },
      { path: "/unauthorized", element: <Unauthorized /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]

const router = createBrowserRouter(routes)

const App = () => <RouterProvider router={router} />

export default App
