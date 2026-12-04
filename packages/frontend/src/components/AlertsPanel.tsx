import { Card, Stack, Text, Title } from "@mantine/core"
import { IconSpeakerphone } from "@tabler/icons-react"
import { useAlerts } from "../api/queries"
import { formatDate } from "../lib/time"

const AlertsPanel = () => {
  const { data: alerts = [] } = useAlerts()
  return (
    <Card withBorder radius="lg" padding="lg" component="aside" aria-labelledby="alerts-title">
      <Title order={2} size="h4" id="alerts-title" mb="sm" style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <IconSpeakerphone size={20} aria-hidden /> Workshop news
      </Title>
      {alerts.length === 0 ? (
        <Text size="sm" c="dimmed">
          No announcements right now.
        </Text>
      ) : (
        <Stack gap="md" component="ul" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {alerts.map((alert) => (
            <li key={alert.id}>
              <Text size="xs" c="dimmed" fw={600}>
                {formatDate(alert.date)}
              </Text>
              <Text size="sm" dir="auto">
                {alert.title}
              </Text>
            </li>
          ))}
        </Stack>
      )}
    </Card>
  )
}

export default AlertsPanel
