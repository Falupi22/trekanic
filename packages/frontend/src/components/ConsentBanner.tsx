import { Anchor, Button, Group, Paper, Text } from "@mantine/core"
import { useState } from "react"
import { getConsent, measurementId, setConsent } from "../lib/analytics"

/** Asks before any analytics cookie is set. "Cookie settings" in the footer reopens it. */
export const ConsentBanner = ({ forceOpen = false, onDone }: { forceOpen?: boolean; onDone?: () => void }) => {
  const [open, setOpen] = useState(() => Boolean(measurementId()) && getConsent() === null)
  if (!(open || forceOpen) || !measurementId()) return null

  const choose = (consent: "granted" | "denied") => {
    setConsent(consent)
    setOpen(false)
    onDone?.()
  }

  return (
    <Paper
      role="region"
      aria-label="Cookie consent"
      withBorder
      shadow="lg"
      radius="lg"
      p="md"
      className="consent-banner"
    >
      <Text size="sm">
        We'd like to use Google Analytics cookies to understand how the site is used. No personal details are sent.{" "}
        <Anchor
          href="https://policies.google.com/technologies/partner-sites"
          target="_blank"
          rel="noopener noreferrer"
          size="sm"
        >
          Learn more
        </Anchor>
      </Text>
      <Group justify="flex-end" mt="sm" gap="xs">
        <Button variant="default" size="xs" onClick={() => choose("denied")}>
          Decline
        </Button>
        <Button size="xs" onClick={() => choose("granted")}>
          Accept
        </Button>
      </Group>
    </Paper>
  )
}

export const CookieSettingsLink = () => {
  const [open, setOpen] = useState(false)
  if (!measurementId()) return null
  return (
    <>
      <Anchor component="button" type="button" size="xs" c="dimmed" onClick={() => setOpen(true)}>
        Cookie settings
      </Anchor>
      {open && <ConsentBanner forceOpen onDone={() => setOpen(false)} />}
    </>
  )
}
