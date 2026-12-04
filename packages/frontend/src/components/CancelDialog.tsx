import { Button, Group, Modal, Text } from "@mantine/core"
import { notifications } from "@mantine/notifications"
import { useCancelAppointment } from "../api/queries"
import { Appointment } from "../api/types"
import { formatDateTime } from "../lib/time"

const CancelDialog = ({ appointment, onClose }: { appointment: Appointment | null; onClose: () => void }) => {
  const cancel = useCancelAppointment()

  const confirm = async () => {
    if (!appointment) return
    try {
      await cancel.mutateAsync(appointment.id)
      notifications.show({
        color: "green",
        title: "Appointment cancelled",
        message: formatDateTime(appointment.datetime),
      })
      onClose()
    } catch (error) {
      notifications.show({ color: "red", title: "Couldn't cancel", message: (error as Error).message })
    }
  }

  return (
    <Modal
      opened={Boolean(appointment)}
      onClose={onClose}
      title="Cancel this appointment?"
      centered
      closeButtonProps={{ "aria-label": "Close" }}
    >
      {appointment && (
        <Text>
          <Text span fw={600} dir="auto">
            {appointment.issue.description}
          </Text>{" "}
          on {formatDateTime(appointment.datetime)}
          {appointment.customerEmail ? ` for ${appointment.customerEmail}` : ""}. This can't be undone.
        </Text>
      )}
      <Group justify="flex-end" mt="lg">
        <Button variant="default" onClick={onClose} data-autofocus>
          Keep it
        </Button>
        <Button color="red" onClick={confirm} loading={cancel.isPending}>
          Cancel appointment
        </Button>
      </Group>
    </Modal>
  )
}

export default CancelDialog
