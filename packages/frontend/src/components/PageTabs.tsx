import { Badge, Tabs } from "@mantine/core"
import { IconBell } from "@tabler/icons-react"
import { ReactNode } from "react"
import { useSearchParams } from "react-router-dom"
import { useHistory } from "../api/queries"

/** "Main view | Notifications" tabs. The open tab lives in the URL (?tab=alerts), so the header bell can link to it. */
const PageTabs = ({
  main,
  mainLabel,
  mainIcon,
  alerts,
}: {
  main: ReactNode
  mainLabel: string
  mainIcon: ReactNode
  alerts: ReactNode
}) => {
  const [params, setParams] = useSearchParams()
  const tab = params.get("tab") === "alerts" ? "alerts" : "main"
  const unread = useHistory().data?.unread ?? 0
  return (
    <Tabs
      value={tab}
      onChange={(value) => setParams(value === "alerts" ? { tab: "alerts" } : {}, { replace: true })}
      keepMounted={false}
      variant="pills"
      radius="xl"
    >
      <Tabs.List mb="lg">
        <Tabs.Tab value="main" leftSection={mainIcon}>
          {mainLabel}
        </Tabs.Tab>
        <Tabs.Tab
          value="alerts"
          leftSection={<IconBell size={16} aria-hidden />}
          rightSection={
            unread > 0 ? (
              <Badge size="xs" circle color="ctc" aria-label={`${unread} new`}>
                {unread}
              </Badge>
            ) : null
          }
        >
          Notifications
        </Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="main">{main}</Tabs.Panel>
      <Tabs.Panel value="alerts">{alerts}</Tabs.Panel>
    </Tabs>
  )
}

export default PageTabs
