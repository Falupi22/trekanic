import { Button, Center, Stack, Text, Title } from "@mantine/core"
import { Link } from "react-router-dom"
import { usePageMeta } from "../lib/usePageMeta"

const NotFound = () => {
  usePageMeta("Page not found")
  return (
    <Center mih="60vh">
      <Stack align="center">
        <Title order={1}>404</Title>
        <Text>This page doesn't exist.</Text>
        <Button component={Link} to="/">
          Go home
        </Button>
      </Stack>
    </Center>
  )
}

export default NotFound
