import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useLocation } from "react-router-dom"

import {
  useArrival,
  useViewParams,
  type ViewName,
} from "@/hooks/use-view-params"

/**
 * The one open row of a list, named in the address. Opening another one closes it, and the row under the finger
 * stays where it is on the screen: browsers without scroll anchoring would let it jump.
 * `ids` are the rows there are, or undefined for as long as that is not known. A row that is gone leaves the address.
 */
export function useOpenRow(name: ViewName, ids: string[] | undefined) {
  const { view, setView } = useViewParams()
  const named = view[name]
  const gone = named !== undefined && ids !== undefined && !ids.includes(named)
  const open = gone ? undefined : named
  const arrives = useArrival()
  const [isMissing, setIsMissing] = useState(false)
  if (gone && arrives && !isMissing) setIsMissing(true)

  useEffect(() => {
    if (gone) setView({ [name]: null })
  }, [gone, name, setView])

  const pressed = useRef<{ row: Element; top: number } | null>(null)
  useLayoutEffect(() => {
    if (!pressed.current) return
    const { row, top } = pressed.current
    pressed.current = null
    window.scrollBy(0, row.getBoundingClientRect().top - top)
  }, [open])

  return {
    open,
    /** Somebody followed a link to a row that was gone by then. */
    isMissing,
    toggle: (id: string, button: Element) => {
      const row = button.closest("li") ?? button
      pressed.current = { row, top: row.getBoundingClientRect().top }
      setView({ [name]: open === id ? null : id })
    },
  }
}

/** For a row that a link can name: brings it into view under the tabs when somebody arrives at it. */
export function useLanding<T extends Element>(open: boolean) {
  const row = useRef<T>(null)
  const { key } = useLocation()
  const lands = useArrival() && open
  useLayoutEffect(() => {
    if (!lands) return
    // The new page first goes to its top. This comes after that and before anything is painted.
    const frame = requestAnimationFrame(() => row.current?.scrollIntoView())
    return () => cancelAnimationFrame(frame)
  }, [lands, key])
  return row
}
