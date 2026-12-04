import { MantineProvider } from "@mantine/core"
import { DatesProvider } from "@mantine/dates"
import { Notifications } from "@mantine/notifications"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render } from "@testing-library/react"
import axe from "axe-core"
import { ReactNode } from "react"
import { createMemoryRouter, RouterProvider } from "react-router-dom"
import { routes } from "../App"
import { AuthProvider } from "../auth/AuthProvider"
import { theme } from "../theme"

export const providers = (
  children: ReactNode,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) => (
  <MantineProvider theme={theme}>
    <DatesProvider settings={{ firstDayOfWeek: 0, weekendDays: [5, 6] }}>
      <Notifications />
      <QueryClientProvider client={client}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    </DatesProvider>
  </MantineProvider>
)

export const renderRoute = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  return { router, ...render(providers(<RouterProvider router={router} />)) }
}

/** axe-core accessibility scan (colour contrast can't be computed in jsdom; it's checked on real renders). */
export const axeViolations = async ({ isolated = false } = {}) => {
  const rules = { "color-contrast": { enabled: false }, region: { enabled: !isolated } } // a component rendered alone has no page landmarks
  const { violations } = await axe.run(document.body, { rules })
  return violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(", ")})`)
}
