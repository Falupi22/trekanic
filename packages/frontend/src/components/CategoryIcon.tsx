import { ThemeIcon } from "@mantine/core"
import { IconTool } from "@tabler/icons-react"

/** Category icons are SVG markup stored in the DB. Shown via <img>, which never runs scripts inside the SVG. */
const CategoryIcon = ({ svg, size = 40 }: { svg?: string; size?: number }) => (
  <ThemeIcon size={size} radius="md" variant="light" aria-hidden>
    {svg ? (
      <img
        src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`}
        alt=""
        width={size * 0.6}
        height={size * 0.6}
        className="category-icon"
      />
    ) : (
      <IconTool size={size * 0.55} />
    )}
  </ThemeIcon>
)

export default CategoryIcon
