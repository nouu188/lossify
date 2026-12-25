import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from "react"
import {
  useLocation,
  useNavigate,
  useNavigationType,
  type Location,
} from "react-router-dom"

/** What a page can keep in its address. Each page says itself which values it knows and leaves out the others. */
export type ViewName =
  | "find"
  | "only"
  | "pick"
  | "person"
  | "todo"
  | "cast"
  | "answers"
  | "group"
  | "album"
  | "week"
export type View = Partial<Record<ViewName, string>>

/** Who made this entry of the history. Missing: somebody followed a link or typed the address. */
export interface ViewState {
  by?: "view" | "tab"
  /** A picture lies over the page in this entry, and Back takes it away (features/pictures/over-entry.ts). */
  over?: Over
}
export interface Over {
  /** `run`: backstage pictures over a page, without the dock. */
  what: "dock" | "full" | "run"
  /** `performance.timeOrigin`: after a reload no picture is open any more, and the entry means nothing. */
  visit: number
  /** This entry and the one under it share one place on the page. */
  scrollKey: string
}
export const BY_TAB: ViewState = { by: "tab" }

/** Asked for but not in the address yet. A second change in the same tap builds on it instead of undoing it. */
let asked: { on: Location; search: string } | null = null

/**
 * What the page shows, kept in its address: Back, a reload and a link bring the same view back. `setView` changes
 * only the names it is given, takes out empty ones, and adds nothing to the history.
 */
export function useViewParams() {
  const location = useLocation()
  const navigate = useNavigate()
  const { search } = location
  const view = useMemo<View>(
    () => Object.fromEntries(new URLSearchParams(search)),
    [search]
  )
  const setView = useCallback(
    (patch: { [name in ViewName]?: string | null }) => {
      const params = new URLSearchParams(
        asked?.on === location ? asked.search : location.search
      )
      for (const [name, value] of Object.entries(patch))
        if (value) params.set(name, value)
        else params.delete(name)
      const next = params.toString()
      asked = { on: location, search: next }
      void navigate(
        { search: next },
        {
          replace: true,
          preventScrollReset: true,
          state: { ...location.state, by: "view" } satisfies ViewState,
        }
      )
    },
    [location, navigate]
  )
  return { view, setView }
}

/** Browsers limit how often an address may change. */
const PAUSE_MS = 300

/** A search field whose text is part of the view. The text itself is there at once, for filtering while typing. */
export function useViewText(name: ViewName) {
  const { view, setView } = useViewParams()
  const { key } = useLocation()
  const address = view[name] ?? ""
  const [text, setText] = useState(address)
  /** What the address says, or was just told to say. Anything else in it comes from Back, a tab or a link. */
  const [known, setKnown] = useState({ key, address })
  if (known.key !== key) {
    setKnown({ key, address })
    if (known.address !== address) setText(address)
  }

  const save = () => {
    if (text === known.address) return
    setKnown({ ...known, address: text })
    setView({ [name]: text })
  }
  const saveLater = useEffectEvent(save)
  useEffect(() => {
    const timer = setTimeout(() => saveLater(), PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text])

  // Leaving the field saves too: the next tap may open another page.
  return { text, setText, save }
}

/**
 * True when somebody followed a link to this address or opened the app at it. Not for Back, which returns to the old
 * place on the page, and not for a tab or a tap on the page itself.
 */
export function useArrival(): boolean {
  const { key, state } = useLocation()
  const type = useNavigationType()
  return (
    !(state as ViewState | null)?.by && (type !== "POP" || key === "default")
  )
}
