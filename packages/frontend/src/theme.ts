import { createTheme, MantineColorsTuple, Notification } from "@mantine/core"

/** CTC's brand red (#ED1B24 is shade 6). Filled buttons use shade 7 so white text keeps 4.5:1+ contrast. */
const ctc: MantineColorsTuple = [
  "#fff0f0",
  "#ffdcdd",
  "#ffb8ba",
  "#ff8c90",
  "#fb5a60",
  "#f5343b",
  "#ed1b24",
  "#d7141d",
  "#b30f17",
  "#8c0b11",
]

export const theme = createTheme({
  colors: { ctc },
  primaryColor: "ctc",
  primaryShade: { light: 7, dark: 7 },
  defaultRadius: "md",
  fontFamily: "'Rubik Variable', Rubik, system-ui, -apple-system, 'Segoe UI', Arial, sans-serif",
  headings: { fontFamily: "'Rubik Variable', Rubik, system-ui, sans-serif", fontWeight: "700" },
  cursorType: "pointer",
  focusRing: "auto",
  other: { ink: "#0b0b0d", navy: "#04194e" },
  components: {
    // Toasts' close buttons need a name for screen readers.
    Notification: Notification.extend({ defaultProps: { closeButtonProps: { "aria-label": "Dismiss" } } }),
  },
})
