import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react"
import {
  NavLink,
  resolvePath,
  useLocation,
  useNavigationType,
  useResolvedPath,
} from "react-router-dom"

import { BY_TAB, useArrival, type ViewState } from "@/hooks/use-view-params"
import { cn } from "@/lib/utils"

export interface PageTab {
  to: string
  label: string
  /** Match only the exact path: the tab a page opens on, when its address has no last part of its own. */
  end?: boolean
}

/** One left edge and one width for the tab strip and every tab. Tabs add no horizontal padding of their own. */
const GUTTER = "mx-auto w-full max-w-6xl px-4 md:px-8"
/** From here on they only fit a 360 px phone in smaller type, closer together. */
const MANY = 5

/** What each tab of the open page showed last: "/app/shows/1/people" → the same with "?find=linh". */
const lastViews = new Map<string, { pathname: string; search: string }>()

/** A tab can have a second address below its own: "/lineup/gear" is a view of "/lineup". */
const tabOf = (page: string, pathname: string) =>
  page + pathname.slice(page.length).split("/").slice(0, 2).join("/")

/** The addresses of the tabs. They keep their view until the page is left; its songs and forms still belong to it. */
function useTabAddresses() {
  const { pathname, search } = useLocation()
  const page = useResolvedPath(".").pathname
  useEffect(() => {
    lastViews.set(tabOf(page, pathname), { pathname, search })
  }, [page, pathname, search])
  useEffect(
    () => () => {
      if (!window.location.pathname.startsWith(`${page}/`)) lastViews.clear()
    },
    [page]
  )
  return (to: string) => {
    const tab = resolvePath(to, page).pathname
    // Pressing the open tab leads to its first view.
    return tab === tabOf(page, pathname)
      ? { pathname: tab, search: "" }
      : { pathname: tab, ...lastViews.get(tab) }
  }
}

/**
 * A page in tabs: its header scrolls away, the strip of tabs stays at the top, the open tab is drawn under it.
 * A pressed tab and a link to a view show their content right under the strip. Otherwise the page opens at its header.
 */
export function TabbedPage({
  header,
  label,
  tabs,
  children,
}: {
  /** Brings its own padding, so that a poster can reach the edges of a phone. */
  header: ReactNode
  /** Names the strip for screen readers: "Pages of this show" */
  label: string
  tabs: readonly PageTab[]
  /** The open tab. */
  children: ReactNode
}) {
  const { pathname, search, hash, key, state } = useLocation()
  const headerBox = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const addressOf = useTabAddresses()
  const arrived = useArrival()
  const pressed =
    useNavigationType() !== "POP" && (state as ViewState | null)?.by === "tab"
  const page = useResolvedPath(".").pathname
  const isView = search !== "" || pathname !== tabOf(page, pathname)
  const linked = arrived && isView && hash === ""

  useLayoutEffect(() => {
    /** How far the header still reaches into view. Below 1: it is out of sight and the strip is at the top. */
    const headerBottom = () =>
      headerBox.current?.getBoundingClientRect().bottom ?? 0
    if (pressed) {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches
      const top = headerBottom()
      window.scrollBy({ top, behavior: top < 1 || still ? "auto" : "smooth" })
    }
    if (!linked) return
    // After the router has put the new page at its top. A row that the link names may have come into view already.
    const frame = requestAnimationFrame(() => {
      if (headerBottom() >= 1) window.scrollBy(0, headerBottom())
    })
    return () => cancelAnimationFrame(frame)
  }, [key, pressed, linked])

  // With large text the strip scrolls sideways: keep the open tab in view. scrollIntoView would move the page too.
  useLayoutEffect(() => {
    // Right before the page is drawn. Asked for here, the browser would work out the whole page once more.
    const frame = requestAnimationFrame(() => {
      const active = strip.current?.querySelector<HTMLElement>(
        '[aria-current="page"]'
      )
      if (strip.current && active)
        strip.current.scrollLeft =
          active.offsetLeft +
          active.offsetWidth / 2 -
          strip.current.clientWidth / 2
    })
    return () => cancelAnimationFrame(frame)
  }, [pathname, tabs.length])

  return (
    <>
      <div ref={headerBox}>{header}</div>
      <nav
        aria-label={label}
        className="sticky top-0 z-20 border-b bg-background"
      >
        <div
          ref={strip}
          className={cn(
            GUTTER,
            "scrollbar-none flex gap-6 overflow-x-auto",
            tabs.length >= MANY
              ? "max-sm:gap-3.5 max-sm:text-sm"
              : "max-[23rem]:gap-5"
          )}
        >
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={addressOf(tab.to)}
              end={tab.end}
              state={BY_TAB}
              preventScrollReset
              className={({ isActive }) =>
                cn(
                  // A short word such as "Ảnh" takes the gaps beside it too, the last one all of the margin.
                  "group/tab relative inline-flex min-h-13 shrink-0 items-center font-semibold whitespace-nowrap transition-colors duration-(--duration-fast) outline-none before:absolute before:-inset-x-[7px] before:inset-y-0 last:before:-right-4",
                  // No transparent line on the others: high contrast mode would draw it.
                  isActive
                    ? "border-b-3 border-ink-text text-foreground"
                    : "pb-[3px] text-muted-foreground hover:text-foreground"
                )
              }
            >
              {/* The strip clips what reaches outside it, so the focus ring goes around the word. */}
              <span className="rounded-xs outline-offset-4 outline-ring group-focus-visible/tab:outline-2">
                {tab.label}
              </span>
            </NavLink>
          ))}
        </div>
      </nav>
      {/* Tall enough for the strip to reach the top, and to stay there while a tab is short, filtered or loading. */}
      <div className={cn(GUTTER, "min-h-svh pt-6 pb-dock md:pt-8")}>
        {children}
      </div>
    </>
  )
}
