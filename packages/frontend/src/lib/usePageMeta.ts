import { useEffect } from "react"

/** Sets the document title, description, and whether search engines may index the page. */
export const usePageMeta = (
  title: string,
  { description, index = false }: { description?: string; index?: boolean } = {},
) => {
  useEffect(() => {
    document.title =
      title === "Trekanic" ? "CTC service booking: book your bike service online" : `${title} | CTC service booking`
    if (description) document.querySelector('meta[name="description"]')?.setAttribute("content", description)
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!robots) {
      robots = document.createElement("meta")
      robots.name = "robots"
      document.head.appendChild(robots)
    }
    robots.content = index ? "index, follow" : "noindex, nofollow" // private pages: hidden from search (access is enforced by the API)
  }, [title, description, index])
}
