import {
  Alert,
  Button,
  Card,
  Container,
  Grid,
  Group,
  SegmentedControl,
  Skeleton,
  Stack,
  Text,
  Title,
} from "@mantine/core"
import { IconCalendarPlus, IconTool } from "@tabler/icons-react"
import dayjs from "dayjs"
import { useState } from "react"
import { useMyAppointments } from "../api/queries"
import { Appointment } from "../api/types"
import { useHistory } from "../api/queries"
import { useAuth } from "../auth/AuthProvider"
import AlertHistory from "../components/AlertHistory"
import AlertsPanel from "../components/AlertsPanel"
import PageTabs from "../components/PageTabs"
import UserBanner from "../components/UserBanner"
import AppointmentCard from "../components/AppointmentCard"
import BookingModal from "../components/BookingModal"
import CancelDialog from "../components/CancelDialog"
import { formatDateTime, isUpcoming } from "../lib/time"
import { usePageMeta } from "../lib/usePageMeta"

const AccountPage = () => {
  usePageMeta("My appointments")
  const { user } = useAuth()
  const unread = useHistory().data?.unread ?? 0
  const { data: appointments = [], isPending, isError, refetch } = useMyAppointments()
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming")
  const [booking, setBooking] = useState<{ open: boolean; appointment: Appointment | null }>({
    open: false,
    appointment: null,
  })
  const [cancelling, setCancelling] = useState<Appointment | null>(null)

  const upcoming = appointments
    .filter((a) => isUpcoming(a.datetime))
    .sort((a, b) => a.datetime.localeCompare(b.datetime))
  const past = appointments.filter((a) => !isUpcoming(a.datetime))
  const shown = tab === "upcoming" ? upcoming : past
  const next = upcoming[0]
  const daysToNext = next ? dayjs(next.datetime).startOf("day").diff(dayjs().startOf("day"), "day") : null

  return (
    <Container size="lg" py="xl">
      {user && (
        <UserBanner
          user={user}
          stats={[
            { label: "Upcoming", value: upcoming.length },
            {
              label: "Next visit",
              value:
                daysToNext === null
                  ? "—"
                  : daysToNext === 0
                  ? "Today"
                  : daysToNext === 1
                  ? "Tomorrow"
                  : `In ${daysToNext} days`,
            },
            { label: "New alerts", value: unread },
          ]}
        />
      )}
      <Group justify="space-between" align="flex-end" mb="lg" mt="xl" gap="md">
        <div>
          <Title order={1}>My appointments</Title>
          <Text c="dimmed" mt={4} aria-live="polite">
            {isPending
              ? "Loading…"
              : next
              ? `Next: ${next.issue.description}, ${formatDateTime(next.datetime)}`
              : "You have no upcoming appointments."}
          </Text>
        </div>
        <Button
          size="md"
          leftSection={<IconCalendarPlus size={18} aria-hidden />}
          onClick={() => setBooking({ open: true, appointment: null })}
        >
          Book appointment
        </Button>
      </Group>

      <PageTabs
        mainLabel="Appointments"
        mainIcon={<IconTool size={16} aria-hidden />}
        alerts={user && <AlertHistory user={user} />}
        main={
          <Grid gutter="xl">
            <Grid.Col span={{ base: 12, md: 8 }}>
              <SegmentedControl
                value={tab}
                onChange={(value) => setTab(value as "upcoming" | "past")}
                data={[
                  { value: "upcoming", label: `Upcoming (${upcoming.length})` },
                  { value: "past", label: `Past (${past.length})` },
                ]}
                mb="md"
                aria-label="Show appointments"
              />
              {isError ? (
                <Alert color="red" title="Couldn't load your appointments">
                  <Button variant="light" color="red" size="xs" mt="xs" onClick={() => refetch()}>
                    Try again
                  </Button>
                </Alert>
              ) : isPending ? (
                <Stack>
                  {[1, 2].map((i) => (
                    <Skeleton key={i} height={150} radius="lg" />
                  ))}
                </Stack>
              ) : shown.length === 0 ? (
                <Card withBorder radius="lg" padding="xl" ta="center">
                  <Text fw={600}>{tab === "upcoming" ? "Nothing booked yet" : "No past appointments"}</Text>
                  {tab === "upcoming" && (
                    <Button variant="light" mt="md" onClick={() => setBooking({ open: true, appointment: null })}>
                      Book your first appointment
                    </Button>
                  )}
                </Card>
              ) : (
                <Stack component="ul" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {shown.map((appointment, index) => (
                    <li
                      key={appointment.id}
                      className="rise-in"
                      style={{ animationDelay: `${Math.min(index, 6) * 60}ms` }}
                    >
                      <AppointmentCard
                        appointment={appointment}
                        onReschedule={(a) => setBooking({ open: true, appointment: a })}
                        onCancel={setCancelling}
                      />
                    </li>
                  ))}
                </Stack>
              )}
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 4 }}>
              <AlertsPanel />
            </Grid.Col>
          </Grid>
        }
      />

      <BookingModal
        opened={booking.open}
        appointment={booking.appointment}
        onClose={() => setBooking({ open: false, appointment: null })}
      />
      <CancelDialog appointment={cancelling} onClose={() => setCancelling(null)} />
    </Container>
  )
}

export default AccountPage
