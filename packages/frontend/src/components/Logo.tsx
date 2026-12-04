import { Group, Text } from "@mantine/core"

/** CTC's logo (white lettering) on the dark header, plus the booking app's name. */
const Logo = () => (
  <Group gap={12} wrap="nowrap">
    <img src="/ctc-logo.png" alt="CTC" width={82} height={36} style={{ objectFit: "contain" }} />
    <Text component="span" fw={500} size="sm" c="gray.4" visibleFrom="xs" className="logo-divider">
      Service booking
    </Text>
  </Group>
)

export default Logo
