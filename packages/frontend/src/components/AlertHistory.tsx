import { Alert, Button, Card, Group, Skeleton, Text, ThemeIcon, Timeline, Title, VisuallyHidden } from "@mantine/core"
import { IconBellCheck, IconCalendarEvent, IconCalendarPlus, IconCalendarX, IconClockX } from "@tabler/icons-react"
import dayjs from "dayjs"
import relativeTime from "dayjs/plugin/relativeTime"
import { useEffect } from "react"
import { useHistory, useMarkHistoryRead } from "../api/queries"
import { User } from "../api/types"
import { describeHistory } from "../realtime/useRealtime"

dayjs.extend(relativeTime)

const ICONS = { created: IconCalendarPlus, updated: IconCalendarEvent, cancelled: IconCalendarX, holdTaken: IconClockX }

/** Everything that happened to the user's bookings, newest first. Opening it marks the entries as read. */
const AlertHistory = ({ user }: { user: User }) => {
  const { data, isPending, isError, refetch } = useHistory()
  const { mutate: markRead, isPending: marking } = useMarkHistoryRead()
  const unread = data?.unread ?? 0

  useEffect(() => {
    if (unread > 0 && !marking) {
      const timer = setTimeout(() => markRead(), 1500) // long enough to notice what's new
      return () => clearTimeout(timer)
    }
  }, [unread, marking, markRead])

  return (
    <Card withBorder radius="lg" padding="lg" className="rise-in">
      <Group justify="space-between" mb="md">
        <Title order={2} size="h4">
          Notifications
        </Title>
        <Text size="sm" c="dimmed" aria-live="polite">
          {unread > 0 ? `${unread} new` : "You're all caught up"}
        </Text>
      </Group>
      {isError ? (
        <Alert color="red" title="Couldn't load your alerts">
          <Button variant="light" color="red" size="xs" mt="xs" onClick={() => refetch()}>
            Try again
          </Button>
        </Alert>
      ) : isPending ? (
        [1, 2, 3].map((i) => <Skeleton key={i} height={48} radius="md" mb="sm" />)
      ) : data.items.length === 0 ? (
        <Group gap="sm" py="lg" justify="center">
          <ThemeIcon variant="light" color="gray" size="lg" radius="xl">
            <IconBellCheck size={18} aria-hidden />
          </ThemeIcon>
          <Text c="dimmed">No alerts yet. Bookings, changes and cancellations will show up here.</Text>
        </Group>
      ) : (
        <Timeline bulletSize={30} lineWidth={2} component="ol" aria-label="Alerts, newest first">
          {data.items.map((entry) => {
            const { title, message, color } = describeHistory(entry, user)
            const Icon = ICONS[entry.type]
            return (
              <Timeline.Item
                key={entry.id}
                component="li"
                color={color}
                bullet={<Icon size={16} aria-hidden />}
                className={entry.read ? undefined : "history-unread"}
                title={
                  <Group gap={6}>
                    <Text fw={600} size="sm" dir="auto">
                      {title}
                    </Text>
                    {!entry.read && (
                      <>
                        <span className="new-dot" aria-hidden />
                        <VisuallyHidden>(new)</VisuallyHidden>
                      </>
                    )}
                  </Group>
                }
              >
                <Text size="sm" c="dimmed">
                  {message}
                </Text>
                <Text size="xs" c="dimmed" mt={2} title={new Date(entry.createdAt).toLocaleString()}>
                  {dayjs(entry.createdAt).fromNow()}
                </Text>
              </Timeline.Item>
            )
          })}
        </Timeline>
      )}
    </Card>
  )
}

export default AlertHistory
