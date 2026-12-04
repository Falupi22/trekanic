import { Avatar, Badge, Card, Group, Stack, Text } from "@mantine/core"
import { ReactNode } from "react"
import { User } from "../api/types"
import { inWorkshop } from "../lib/time"

export interface BannerStat {
  label: string
  value: ReactNode
}

const greeting = () => {
  const hour = inWorkshop(new Date()).hour()
  return hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
}

/** "customer.name@x.com" -> "Customer Name" (we only know the email). */
export const displayName = (email: string) =>
  email
    .split("@")[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ")

const initials = (email: string) =>
  displayName(email)
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")

/** A small, friendly banner: who is signed in, and a few numbers that matter to them right now. */
const UserBanner = ({ user, stats }: { user: User; stats: BannerStat[] }) => (
  <Card radius="lg" padding="lg" mb="lg" className="user-banner rise-in" component="section" aria-label="Your account">
    <Group justify="space-between" align="center" gap="lg">
      <Group gap="md" wrap="nowrap">
        <Avatar size={56} radius="xl" color="ctc" variant="filled" className="user-avatar" aria-hidden>
          {initials(user.email)}
        </Avatar>
        <Stack gap={2}>
          <Text size="sm" className="banner-muted">
            {greeting()},
          </Text>
          <Group gap="xs" wrap="nowrap">
            <Text fw={700} size="xl" className="banner-name">
              {displayName(user.email)}
            </Text>
            <Badge variant="white" color="dark" size="sm">
              {user.isAdmin ? "Workshop admin" : "Customer"}
            </Badge>
          </Group>
          <Text size="xs" className="banner-muted" truncate maw={260}>
            {user.email}
          </Text>
        </Stack>
      </Group>
      <Group gap="lg" component="dl" className="banner-stats">
        {stats.map((stat) => (
          <div key={stat.label}>
            <Text component="dt" size="xs" className="banner-muted">
              {stat.label}
            </Text>
            <Text component="dd" fw={700} size="lg" m={0}>
              {stat.value}
            </Text>
          </div>
        ))}
      </Group>
    </Group>
  </Card>
)

export default UserBanner
