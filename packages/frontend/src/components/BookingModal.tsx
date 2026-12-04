import {
  Alert,
  Button,
  Chip,
  Group,
  LoadingOverlay,
  Modal,
  NumberInput,
  Paper,
  Progress,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
} from "@mantine/core"
import { DatePicker } from "@mantine/dates"
import { useMediaQuery } from "@mantine/hooks"
import { notifications } from "@mantine/notifications"
import { IconAlertTriangle, IconHourglassHigh } from "@tabler/icons-react"
import { useQueryClient } from "@tanstack/react-query"
import dayjs from "dayjs"
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { api, ApiError } from "../api/client"
import { useAvailability, useIssues, useMechanics, useSaveAppointment } from "../api/queries"
import { Appointment, Hold } from "../api/types"
import { trackEvent } from "../lib/analytics"
import { atWorkshopHour, formatDateTime, hourLabel, inWorkshop, workshopDay } from "../lib/time"
import { onHoldTaken } from "../realtime/useRealtime"

const MAX_DESCRIPTION = 250
const WINDOW_DAYS = 42
const HOLD_MS = 5 * 60 * 1000

const countdown = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

interface Props {
  opened: boolean
  onClose: () => void
  /** Set when rescheduling / editing an existing appointment. */
  appointment?: Appointment | null
  admin?: boolean
}

const toDay = (date: Date) => dayjs(date).format("YYYY-MM-DD")
const fromDay = (day: string) => dayjs(day).toDate()
const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

const BookingModal = ({ opened, onClose, appointment, admin = false }: Props) => {
  const fullScreen = useMediaQuery("(max-width: 48em)")
  const today = workshopDay(new Date())
  const editing = Boolean(appointment)

  const [issue, setIssue] = useState<string | null>(null)
  const [description, setDescription] = useState("")
  const [catalogNumber, setCatalogNumber] = useState<number | string>("")
  const [day, setDay] = useState<string | null>(null)
  const [hour, setHour] = useState<number | null>(null)
  const [mechanic, setMechanic] = useState<string | null>(null)
  const [month, setMonth] = useState<Date>(new Date())
  const [submitted, setSubmitted] = useState(false)
  const [slotLost, setSlotLost] = useState(false)
  const idempotencyKey = useRef(newKey())
  const client = useQueryClient()

  // Holding the picked time (new bookings only): nobody else can take it for 5 minutes.
  const [hold, setHold] = useState<Hold | null>(null)
  const [holdExpired, setHoldExpired] = useState(false)
  const [holdTaken, setHoldTaken] = useState(false)
  const [now, setNow] = useState(Date.now())
  const holdRef = useRef<Hold | null>(null)
  const holdRequest = useRef(0) // ignore answers to older requests when the user clicks quickly
  holdRef.current = hold

  const dropHold = useCallback(() => {
    holdRequest.current++
    const current = holdRef.current
    holdRef.current = null
    setHold(null)
    if (current) api.releaseHold(current.id).catch(() => undefined) // it also expires on its own
  }, [])

  const close = () => {
    dropHold()
    onClose()
  }

  // Reset the form every time it opens.
  useEffect(() => {
    if (!opened) return
    setHold(null)
    setHoldExpired(false)
    setHoldTaken(false)
    idempotencyKey.current = newKey()
    setSubmitted(false)
    setSlotLost(false)
    setIssue(appointment?.issue.id ?? null)
    setDescription(appointment?.description ?? "")
    setCatalogNumber(appointment?.product.catalogNumber ?? "")
    setDay(appointment ? workshopDay(appointment.datetime) : null)
    setHour(appointment ? inWorkshop(appointment.datetime).hour() : null)
    setMechanic(appointment?.mechanic.id ?? null)
    setMonth(appointment ? fromDay(workshopDay(appointment.datetime)) : new Date())
  }, [opened, appointment])

  const issues = useIssues()
  const mechanics = useMechanics(admin && opened)
  const from =
    dayjs(month).startOf("month").format("YYYY-MM-DD") < today
      ? today
      : dayjs(month).startOf("month").format("YYYY-MM-DD")
  const availability = useAvailability(from, opened ? issue : null, appointment?.id)
  const freeHours = (day && availability.data?.[day]) || []

  // Someone else just booked the chosen time (pushed over the socket): tell the user instead of failing on submit.
  useEffect(() => {
    if (hour !== null && day && availability.data && day in availability.data && !freeHours.includes(hour)) {
      setSlotLost(true)
      setHour(null)
    }
  }, [availability.data, day, hour, freeHours])

  const pickHour = (value: number) => {
    setHour(value)
    setSlotLost(false)
    setHoldExpired(false)
    setHoldTaken(false)
    if (editing || !issue || !day) return
    const request = ++holdRequest.current
    api
      .holdSlot({ issue, datetime: atWorkshopHour(day, value) })
      .then((created) => {
        if (request === holdRequest.current) setHold(created) // the server already replaced any earlier hold
      })
      .catch((error) => {
        if (request !== holdRequest.current) return
        setHold(null)
        if (error instanceof ApiError && error.status === 409) {
          setSlotLost(true)
          setHour(null)
          client.invalidateQueries({ queryKey: ["availability"] })
        } // other failures: booking still works without a hold
      })
  }

  // Count down the hold; when it runs out the time goes back to everyone.
  useEffect(() => {
    if (!hold) return
    const tick = () => {
      const left = new Date(hold.expiresAt).getTime() - Date.now()
      setNow(Date.now())
      if (left <= 0) {
        holdRef.current = null
        setHold(null)
        setHour(null)
        setHoldExpired(true)
        client.invalidateQueries({ queryKey: ["availability"] })
      }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [hold, client])

  // The workshop booked the time we were holding: it's gone, ask for another one.
  useEffect(
    () =>
      onHoldTaken((holdId) => {
        if (holdRef.current?.id !== holdId) return
        holdRef.current = null
        setHold(null)
        setHour(null)
        setHoldTaken(true)
      }),
    [],
  )

  // Leaving the page with the form open also lets the time go.
  useEffect(() => () => dropHold(), [dropHold])

  const issueOptions = useMemo(
    () =>
      (issues.data ?? []).map((category) => ({
        group: `${category.name} · ${category.durationHours}h`,
        items: category.issues.map((i) => ({
          value: i.id,
          label: i.price != null ? `${i.description} (₪${i.price})` : i.description,
        })),
      })),
    [issues.data],
  )

  const errors = {
    issue: !issue ? "Choose a service" : null,
    description: !description.trim()
      ? "Describe the problem"
      : description.length > MAX_DESCRIPTION
      ? `At most ${MAX_DESCRIPTION} characters`
      : null,
    catalogNumber:
      !Number.isInteger(Number(catalogNumber)) || Number(catalogNumber) < 1 ? "Enter your bike's catalog number" : null,
    time: !day || hour === null ? "Pick a day and time" : null,
  }
  const show = (key: keyof typeof errors) => (submitted ? errors[key] : null)

  const save = useSaveAppointment()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean) || save.isPending || !day || hour === null || !issue) return
    const datetime = atWorkshopHour(day, hour)
    try {
      await save.mutateAsync({
        id: appointment?.id,
        idempotencyKey: idempotencyKey.current,
        input: {
          issue,
          description: description.trim(),
          catalogNumber: Number(catalogNumber),
          datetime,
          ...(admin && mechanic ? { mechanic } : {}),
          ...(!editing && hold ? { holdId: hold.id } : {}),
        },
      })
      holdRef.current = null // the booking now owns the held time
      setHold(null)
      trackEvent(editing ? "appointment_rescheduled" : "appointment_booked")
      notifications.show({
        color: "green",
        title: editing ? "Appointment updated" : "You're booked!",
        message: formatDateTime(datetime),
      })
      onClose()
    } catch (error) {
      const conflict = error instanceof ApiError && error.status === 409
      notifications.show({
        color: "red",
        title: conflict ? "That time was just taken" : "Couldn't save",
        message: (error as Error).message,
      })
      if (conflict) setHour(null)
    }
  }

  return (
    <Modal
      opened={opened}
      onClose={close}
      title={editing ? "Reschedule appointment" : "Book an appointment"}
      size="xl"
      fullScreen={fullScreen}
      radius="lg"
      closeButtonProps={{ "aria-label": "Close" }}
    >
      <form onSubmit={submit} noValidate>
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xl">
          <Stack gap="md">
            <Select
              label="Service"
              placeholder={issues.isPending ? "Loading services…" : "What needs fixing?"}
              data={issueOptions}
              value={issue}
              onChange={(value) => {
                setIssue(value)
                setHour(null)
                dropHold()
              }}
              searchable
              nothingFoundMessage="No matching service"
              error={show("issue")}
              required
              data-autofocus
            />
            <NumberInput
              label="Bike catalog number"
              description="Printed on your bike's frame or receipt"
              value={catalogNumber}
              onChange={setCatalogNumber}
              min={1}
              allowDecimal={false}
              allowNegative={false}
              hideControls
              error={show("catalogNumber")}
              required
            />
            <Textarea
              label="What's the problem?"
              value={description}
              onChange={(e) => setDescription(e.currentTarget.value)}
              autosize
              minRows={3}
              maxLength={MAX_DESCRIPTION}
              description={`${description.length}/${MAX_DESCRIPTION}`}
              error={show("description")}
              required
              dir="auto"
            />
            {admin && (
              <Select
                label="Mechanic"
                description="Leave as is to keep the current mechanic"
                data={(mechanics.data ?? []).map((m) => ({ value: m.id, label: m.fullName }))}
                value={mechanic}
                onChange={setMechanic}
              />
            )}
          </Stack>

          <Stack gap="sm" pos="relative">
            <LoadingOverlay visible={Boolean(issue) && availability.isPending} zIndex={5} overlayProps={{ blur: 1 }} />
            <Text fw={500} size="sm" id="date-label">
              Day{" "}
              <Text span c="red" aria-hidden>
                *
              </Text>
            </Text>
            {!issue ? (
              <Text size="sm" c="dimmed">
                Choose a service first to see free times.
              </Text>
            ) : (
              <>
                <DatePicker
                  aria-labelledby="date-label"
                  value={day ? fromDay(day) : null}
                  onChange={(date) => {
                    setDay(date ? toDay(date) : null)
                    setHour(null)
                    setSlotLost(false)
                    dropHold()
                  }}
                  date={month}
                  onDateChange={setMonth}
                  previousLabel="Previous month"
                  nextLabel="Next month"
                  minDate={fromDay(today)}
                  maxDate={dayjs(fromDay(today)).add(89, "day").toDate()}
                  excludeDate={(date) => {
                    const key = toDay(date)
                    return (
                      !availability.data?.[key]?.length &&
                      key >= from &&
                      key < dayjs(from).add(WINDOW_DAYS, "day").format("YYYY-MM-DD")
                    )
                  }}
                  getDayProps={(date) => ({ "aria-label": dayjs(date).format("dddd, D MMMM YYYY") })}
                />
                <Text fw={500} size="sm" id="time-label">
                  Time{" "}
                  <Text span c="red" aria-hidden>
                    *
                  </Text>
                </Text>
                {holdTaken && (
                  <Alert color="orange" icon={<IconAlertTriangle size={18} />} role="alert" p="xs">
                    The workshop needed the time you were holding. Please choose another.
                  </Alert>
                )}
                {slotLost && (
                  <Alert color="yellow" icon={<IconAlertTriangle size={18} />} role="alert" p="xs">
                    Someone just booked the time you picked. Please choose another.
                  </Alert>
                )}
                {!day ? (
                  <Text size="sm" c="dimmed">
                    Pick a day to see free times.
                  </Text>
                ) : freeHours.length === 0 ? (
                  <Text size="sm" c="dimmed">
                    No free times on this day.
                  </Text>
                ) : (
                  <Chip.Group
                    multiple={false}
                    value={hour === null ? null : String(hour)}
                    onChange={(value) => pickHour(Number(value))}
                  >
                    <Group gap="xs" role="radiogroup" aria-labelledby="time-label">
                      {freeHours.map((h) => (
                        <Chip key={h} value={String(h)} variant="outline" radius="md">
                          {hourLabel(h)}
                        </Chip>
                      ))}
                    </Group>
                  </Chip.Group>
                )}
                {hold && hour !== null && (
                  <Paper withBorder radius="md" p="sm" className="rise-in">
                    <Group gap="xs" wrap="nowrap" mb={6}>
                      <IconHourglassHigh size={18} aria-hidden />
                      <Text size="sm">
                        We're holding <b>{hourLabel(hour)}</b> for you for 5 minutes.{" "}
                        <Text span c="dimmed">
                          ({countdown(new Date(hold.expiresAt).getTime() - now)} left)
                        </Text>
                      </Text>
                    </Group>
                    <Progress
                      className="hold-progress"
                      value={Math.max(0, ((new Date(hold.expiresAt).getTime() - now) / HOLD_MS) * 100)}
                      size="sm"
                      radius="xl"
                      aria-label="Time left on your hold"
                    />
                  </Paper>
                )}
                {holdExpired && (
                  <Alert color="yellow" icon={<IconHourglassHigh size={18} />} role="alert" p="xs">
                    Your 5-minute hold ran out, so the time went back to everyone. Please pick a time again.
                  </Alert>
                )}
                {show("time") && (
                  <Text size="xs" c="red" role="alert">
                    {errors.time}
                  </Text>
                )}
              </>
            )}
          </Stack>
        </SimpleGrid>

        <Group justify="flex-end" mt="xl">
          <Button variant="default" onClick={close}>
            Back
          </Button>
          <Button type="submit" loading={save.isPending}>
            {editing ? "Save changes" : "Book appointment"}
          </Button>
        </Group>
      </form>
    </Modal>
  )
}

export default BookingModal
