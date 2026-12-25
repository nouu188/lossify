import { createContext, use, useState, useSyncExternalStore } from "react"

import type { SortList } from "@/contracts/constants"
import { holdPlace } from "@/features/pictures/hold-place"
import { loadDock } from "@/features/pictures/load-dock"
import { useOverEntry } from "@/features/pictures/over-entry"
import { useMediaQuery } from "@/hooks/use-media-query"
import { onceLoaded } from "@/lib/once-loaded"

export const dockCode = onceLoaded(loadDock)

/** Where the pictures come from. Only ids: what they stand for is asked from the same place as the page beside it. */
export type DockSource =
  | { albumId: string }
  /** The sheet music of a song. */
  | { songId: string }
  | { sorted: SortList }
  /** The album "Backstage", or only what is kept of it. */
  | { backstage: true; only?: "kept" }

export interface Docked {
  spaceId: string
  from: DockSource
  /** null: the first one. */
  driveId: string | null
  /** Only its bar. */
  folded: boolean
  /** Counts how often something was opened, also the same picture again. */
  opened: number
}

export interface PictureDockState {
  docked: Docked | null
  /** It is on the page: not while its code is on the way, and not where a page has no room for it. */
  isDrawn: boolean
  setDrawn: (isDrawn: boolean) => void
  /** From lg it is a column beside the page. */
  isColumn: boolean
  /**
   * `pressed`: what somebody pressed for it. `backCloses`: they look through an album, and below lg, where the picture
   * covers a part of the page, Back closes it first. `isFull`: on the whole screen at once.
   */
  open: (
    what: Pick<Docked, "spaceId" | "from" | "driveId">,
    pressed: Element,
    options?: { backCloses?: boolean; isFull?: boolean }
  ) => void
  change: (what: Partial<Pick<Docked, "from" | "driveId" | "folded">>) => void
  /** Somebody closes it. */
  close: () => void
  /** What it showed is gone, or the reader is. */
  end: () => void
}

/** What on the page belongs to the open picture: its square in an album, or the button for the sheet music of a song. */
export const openerOfDock = () =>
  document.querySelector<HTMLElement>(
    '[data-docks]:is([aria-current="true"], [aria-expanded="true"])'
  )

/** The focus goes back to it. For the moment before the dock ends: after that nothing says which one it was. */
export const focusOpener = () => {
  const target = openerOfDock() ?? document.getElementById("main")
  setTimeout(() => target?.focus({ preventScroll: true }))
}

/** In memory only, for one visit. It lives in the layout, so that it stays from one page of a show to the next. */
export function useDockState(): PictureDockState {
  const [docked, setDocked] = useState<Docked | null>(null)
  const [isDrawn, setDrawn] = useState(false)
  const isColumn = useMediaQuery("(width >= 64rem)")
  const { over, put, leave } = useOverEntry()
  const end = () => {
    if (isColumn && isDrawn) holdPlace(openerOfDock())
    setDocked(null)
  }
  return {
    docked,
    isDrawn,
    setDrawn,
    isColumn,
    open: (what, pressed, { backCloses = false, isFull = false } = {}) =>
      dockCode.open(() => {
        // The first time its code may take a while, and the reader may have gone on.
        if (!pressed.isConnected) return
        if (isColumn && !isDrawn) holdPlace(pressed)
        setDocked((before) => ({
          ...what,
          folded: false,
          opened: (before?.opened ?? 0) + 1,
        }))
        if (isFull) void put("full")
        else if (backCloses && !isColumn && !over) void put("dock")
      }),
    change: (what) => setDocked((now) => now && { ...now, ...what }),
    // The dock ends when this arrives at the entry below.
    close: () => (over === "dock" ? leave() : end()),
    end,
  }
}

export const PictureDockContext = createContext<PictureDockState | null>(null)

const NONE: PictureDockState = {
  docked: null,
  isDrawn: false,
  setDrawn: () => undefined,
  isColumn: false,
  open: () => undefined,
  change: () => undefined,
  close: () => undefined,
  end: () => undefined,
}
/** The picture beside the page. Outside the layout there is none. */
export const usePictureDock = (): PictureDockState =>
  use(PictureDockContext) ?? NONE

const onResize = (changed: () => void) => {
  window.addEventListener("resize", changed)
  return () => window.removeEventListener("resize", changed)
}
const readCovers = () =>
  parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--dock-covers")
  ) || 0

/** How far the dock reaches up from the lower edge of the window, in px. 0: there is none, or it is beside the page. */
export function useDockCovers(): number {
  // Read again whenever the dock comes, folds or goes.
  usePictureDock()
  return useSyncExternalStore(onResize, readCovers)
}
