import { EventClickArg, EventContentArg } from "@fullcalendar/core"
import listPlugin from "@fullcalendar/list"
import FullCalendar from "@fullcalendar/react"
import timeGridPlugin from "@fullcalendar/timegrid"
import { Badge, Button, Card, Chip, Container, Drawer, Group, Stack, Text, Title } from "@mantine/core"
import { useMediaQuery } from "@mantine/hooks"
import { IconCalendarWeek } from "@tabler/icons-react"
import { useAuth } from "../auth/AuthProvider"
import AlertHistory from "../components/AlertHistory"
import PageTabs from "../components/PageTabs"
import UserBanner from "../components/UserBanner"
import { workshopDay } from "../lib/time"
import { useMemo, useState } from "react"
import { useAdminAppointments, useHistory, useMechanics } from "../api/queries"
import { Appointment } from "../api/types"
import AppointmentCard from "../components/AppointmentCard"
import BookingModal from "../components/BookingModal"
import CancelDialog from "../components/CancelDialog"
import { usePageMeta } from "../lib/usePageMeta"

// Validated categorical palette (fixed order); a mechanic keeps the same colour across views and filters.
const MECHANIC_COLORS = ["#1c7ed6", "#e8590c", "#0ca678", "#f08c00", "#d6336c", "#2b8a3e", "#6741d9", "#e03131"]

const AdminPage = () => {
  usePageMeta("Workshop schedule")
  const { user } = useAuth()
  const unread = useHistory().data?.unread ?? 0
  const mobile = useMediaQuery("(max-width: 48em)")
  const [range, setRange] = useState({ from: "", to: "" })
  const [hidden, setHidden] = useState<string[]>([])
  const [selected, setSelected] = useState<Appointment | null>(null)
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [cancelling, setCancelling] = useState<Appointment | null>(null)

  const { data: appointments = [], isFetching } = useAdminAppointments(range.from, range.to)
  const { data: mechanics = [] } = useMechanics(true)
  const colorOf = useMemo(() => {
    const byId = new Map(mechanics.map((m, i) => [m.id, MECHANIC_COLORS[i % MECHANIC_COLORS.length]]))
    return (id: string) => byId.get(id) ?? "#868e96"
  }, [mechanics])

  const events = appointments
    .filter((a) => !hidden.includes(a.mechanic.id))
    .map((a) => ({
      id: a.id,
      title: a.issue.description,
      start: a.datetime,
      end: new Date(new Date(a.datetime).getTime() + a.durationHours * 3600000).toISOString(),
      backgroundColor: colorOf(a.mechanic.id),
      borderColor: colorOf(a.mechanic.id),
      extendedProps: { appointment: a },
    }))

  const renderEvent = ({ event, timeText }: EventContentArg) => {
    const a = event.extendedProps.appointment as Appointment
    return (
      <div className="fc-event-body">
        <strong>{timeText}</strong> <span dir="auto">{event.title}</span>
        <div className="fc-event-meta">
          {a.mechanic.fullName} · {a.customerEmail}
        </div>
      </div>
    )
  }

  const today = workshopDay(new Date())
  const todayCount = appointments.filter((a) => workshopDay(a.datetime) === today).length

  return (
    <Container size="xl" py="xl">
      {user && (
        <UserBanner
          user={user}
          stats={[
            { label: "In this view", value: appointments.length },
            { label: "Today", value: todayCount },
            { label: "Mechanics", value: mechanics.length },
            { label: "New alerts", value: unread },
          ]}
        />
      )}
      <PageTabs
        mainLabel="Schedule"
        mainIcon={<IconCalendarWeek size={16} aria-hidden />}
        alerts={user && <AlertHistory user={user} />}
        main={
          <>
            <Group justify="space-between" align="flex-end" mb="md">
              <div>
                <Title order={1}>Workshop schedule</Title>
                <Text c="dimmed" aria-live="polite">
                  {isFetching ? "Updating…" : `${appointments.length} appointments in view`}
                </Text>
              </div>
              <Group gap="xs" role="group" aria-label="Show mechanics">
                {mechanics.map((m) => (
                  <Chip
                    key={m.id}
                    checked={!hidden.includes(m.id)}
                    onChange={(checked) => setHidden((h) => (checked ? h.filter((id) => id !== m.id) : [...h, m.id]))}
                    variant="outline"
                    icon={<span className="swatch" style={{ background: colorOf(m.id) }} />}
                  >
                    {m.fullName}
                  </Chip>
                ))}
              </Group>
            </Group>

            <Card withBorder radius="lg" padding={mobile ? "xs" : "md"}>
              <FullCalendar
                key={mobile ? "mobile" : "desktop"}
                plugins={[timeGridPlugin, listPlugin]}
                initialView={mobile ? "listWeek" : "timeGridWeek"}
                headerToolbar={
                  mobile
                    ? { left: "prev,next", center: "title", right: "today" }
                    : { left: "prev,next today", center: "title", right: "timeGridDay,timeGridWeek,listWeek" }
                }
                buttonText={{ today: "Today", day: "Day", week: "Week", list: "List" }}
                hiddenDays={[5, 6]}
                eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
                slotLabelFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
                dayHeaderFormat={
                  mobile ? undefined : { weekday: "short", day: "numeric", month: "numeric", omitCommas: true }
                }
                slotMinTime="08:00:00"
                slotMaxTime="22:00:00"
                allDaySlot={false}
                nowIndicator
                height="auto"
                expandRows
                firstDay={0}
                eventInteractive
                events={events}
                eventContent={renderEvent}
                eventClick={(info: EventClickArg) => setSelected(info.event.extendedProps.appointment as Appointment)}
                datesSet={({ start, end }) => setRange({ from: start.toISOString(), to: end.toISOString() })}
                noEventsContent="No appointments this week"
              />
            </Card>
          </>
        }
      />

      <Drawer
        opened={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Appointment"
        position="right"
        size="md"
        closeButtonProps={{ "aria-label": "Close" }}
      >
        {selected && (
          <Stack>
            <Badge
              variant="dot"
              color="gray"
              size="lg"
              styles={{ root: { borderColor: colorOf(selected.mechanic.id) } }}
            >
              {selected.customerEmail}
            </Badge>
            <AppointmentCard appointment={selected} />
            <Group>
              <Button
                onClick={() => {
                  setEditing(selected)
                  setSelected(null)
                }}
              >
                Edit or reschedule
              </Button>
              <Button
                color="red"
                variant="light"
                onClick={() => {
                  setCancelling(selected)
                  setSelected(null)
                }}
              >
                Cancel
              </Button>
            </Group>
          </Stack>
        )}
      </Drawer>

      <BookingModal opened={Boolean(editing)} appointment={editing} admin onClose={() => setEditing(null)} />
      <CancelDialog appointment={cancelling} onClose={() => setCancelling(null)} />
    </Container>
  )
}

export default AdminPage
