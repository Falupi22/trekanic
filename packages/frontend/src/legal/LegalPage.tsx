import { Container, Stack, Text, Title, TypographyStylesProvider } from "@mantine/core"
import type { ReactNode } from "react"
import { usePageMeta } from "../lib/usePageMeta"
import { SITE } from "./site"

export const LegalPage = ({ title, children }: { title: string; children: ReactNode }) => {
  usePageMeta(title)
  return (
    <Container size="md" py="lg">
      <Stack gap="xs">
        <Title order={1}>{title}</Title>
        <Text c="dimmed" size="sm">
          Last updated: {SITE.lastUpdated}
        </Text>
        <TypographyStylesProvider>{children}</TypographyStylesProvider>
      </Stack>
    </Container>
  )
}
