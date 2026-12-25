import { useLayoutEffect, useRef } from "react"
import { NavLink, useLocation, useNavigationType } from "react-router-dom"

import { BY_TAB, type ViewState } from "@/hooks/use-view-params"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/**
 * The two views of the tab Setlist: what is played, and what somebody has to bring for it. It is the first thing in the
 * first line of both, also while they load and when they are empty. Looks like a segmented ToggleGroup, but leads to an
 * address.
 */
export function SetlistViews({ spaceId }: { spaceId: string }) {
  const words = useTexts("show").gear.views
  const songs = `/app/shows/${spaceId}/lineup`
  const { state } = useLocation()
  // A reload keeps the state of the entry, but nobody has pressed anything.
  const isPressed =
    useNavigationType() !== "POP" && (state as ViewState | null)?.by === "tab"
  const links = useRef<HTMLElement>(null)
  // Each page draws its own switch. The keyboard stays on it when the one that was pressed goes away with its page.
  useLayoutEffect(() => {
    if (isPressed && document.activeElement === document.body)
      links.current
        ?.querySelector<HTMLElement>('[aria-current="page"]')
        ?.focus({ preventScroll: true })
  }, [isPressed])
  return (
    <nav
      ref={links}
      aria-label={words.label}
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-muted p-1"
    >
      {[
        { to: songs, label: words.songs },
        { to: `${songs}/gear`, label: words.gear },
      ].map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          end
          state={BY_TAB}
          preventScrollReset
          className={({ isActive }) =>
            cn(
              "inline-flex min-h-8 min-w-11 items-center justify-center rounded-lg px-3.5 text-sm font-semibold whitespace-nowrap transition-colors duration-(--duration-fast) pointer-coarse:min-h-11",
              isActive
                ? "bg-card shadow-sm dark:bg-foreground/15"
                : "text-muted-foreground hover:text-foreground"
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
