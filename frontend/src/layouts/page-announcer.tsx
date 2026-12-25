import { useEffect, useRef, useState } from "react"
import { useLocation } from "react-router-dom"

import { LiveRegion } from "@/components/states/live-region"

/** The title in index.html, there while a page has none of its own yet. */
const NO_TITLE = "Lossify"

/**
 * What a browser does by itself between real pages: says the title of the new one, and starts the keyboard at its
 * top when the focused link went away with the old one.
 */
export function PageAnnouncer() {
  const { pathname } = useLocation()
  const announced = useRef(pathname)
  const [title, setTitle] = useState("")

  useEffect(() => {
    if (announced.current === pathname) return
    announced.current = pathname
    if (document.activeElement === document.body)
      document.getElementById("main")?.focus({ preventScroll: true })

    const announce = () =>
      document.title !== NO_TITLE && setTitle(document.title)
    announce()
    // A song or a show has its title only once it has loaded.
    const titles = new MutationObserver(announce)
    titles.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    return () => titles.disconnect()
  }, [pathname])

  return <LiveRegion message={title} />
}
