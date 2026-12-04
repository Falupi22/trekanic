import { Badge, Button, Card, Group, Stack, Text } from "@mantine/core"
import { IconCalendarEvent, IconClock, IconTool, IconUser } from "@tabler/icons-react"
import { Appointment } from "../api/types"
import { formatDate, formatTime, isUpcoming } from "../lib/time"
import CategoryIcon from "./CategoryIcon"

interface Props {
  appointment: Appointment
  onReschedule?: (appointment: Appointment) => void
  onCancel?: (appointment: Appointment) => void
}

const Fact = ({ icon: Icon, children }: { icon: typeof IconClock; children: React.ReactNode }) => (
  <Group gap={6} wrap="nowrap">
    <Icon size={16} aria-hidden style={{ flexShrink: 0, opacity: 0.7 }} />
    <Text size="sm">{children}</Text>
  </Group>
)

const AppointmentCard = ({ appointment, onReschedule, onCancel }: Props) => {
  const upcoming = isUpcoming(appointment.datetime)
  const end = new Date(new Date(appointment.datetime).getTime() + appointment.durationHours * 3600000).toISOString()

  return (
    <Card
      withBorder
      radius="lg"
      padding="lg"
      component="article"
      className="appointment-card"
      aria-label={`${appointment.issue.description}, ${formatDate(appointment.datetime)}`}
    >
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="md">
        <Group gap="md" wrap="nowrap" align="flex-start">
          <CategoryIcon svg={appointment.issue.category.iconSvg} />
          <Stack gap={2}>
            <Text fw={700} dir="auto">
              {appointment.issue.description}
            </Text>
            <Text size="sm" c="dimmed" dir="auto">
              {appointment.issue.category.name}
            </Text>
          </Stack>
        </Group>
        {appointment.issue.price != null && (
          <Badge variant="light" size="lg" style={{ flexShrink: 0 }}>
            ₪{appointment.issue.price}
          </Badge>
        )}
      </Group>

      <Group gap="lg" mt="md" wrap="wrap">
        <Fact icon={IconCalendarEvent}>
          <time dateTime={appointment.datetime}>{formatDate(appointment.datetime)}</time>
        </Fact>
        <Fact icon={IconClock}>
          {formatTime(appointment.datetime)}–{formatTime(end)}
        </Fact>
        <Fact icon={IconUser}>{appointment.mechanic.fullName}</Fact>
        <Fact icon={IconTool}>Bike #{appointment.product.catalogNumber}</Fact>
      </Group>

      {appointment.description && (
        <Text size="sm" mt="sm" c="dimmed" dir="auto" lineClamp={3}>
          “{appointment.description}”
        </Text>
      )}

      {upcoming && (onReschedule || onCancel) && (
        <Group mt="md" gap="sm">
          {onReschedule && (
            <Button variant="light" onClick={() => onReschedule(appointment)}>
              Reschedule
            </Button>
          )}
          {onCancel && (
            <Button variant="subtle" color="red" onClick={() => onCancel(appointment)}>
              Cancel
            </Button>
          )}
        </Group>
      )}
    </Card>
  )
}

export default AppointmentCard
