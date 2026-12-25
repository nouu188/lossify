import { lazy, Suspense, useEffect, useState } from "react"
import { Outlet, useMatches, type UIMatch } from "react-router-dom"

import { useAppDispatch, useAppSelector } from "@/app/hooks"
import { useRealtime } from "@/app/realtime/use-realtime"
import { useSession } from "@/app/session/use-session"
import { OfflineBanner } from "@/components/states/offline-banner"
import { AssistantDock } from "@/features/ai/assistant-dock"
import {
  onlineChanged,
  workspaceSelected,
} from "@/features/app-state/app-state-slice"
import { useHasWaited } from "@/features/backstage/use-has-waited"
import {
  PictureDockContext,
  useDockState,
} from "@/features/pictures/dock-context"
import { loadDock } from "@/features/pictures/load-dock"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useOnline } from "@/hooks/use-online"
import { AppHeader } from "@/layouts/app-header"
import { AppSidebar } from "@/layouts/app-sidebar"
import { BottomNav } from "@/layouts/bottom-nav"
import { cn } from "@/lib/utils"
import { FillFreeTime } from "@/pages/availability/fill-free-time"
import { showsWaiting } from "@/pages/show/pictures/sort/sort-waiting"
import { useTexts } from "@/texts"

// Opened by few visits: its code loads on the first Ctrl K.
const CommandPalette = lazy(async () => ({
  default: (await import("@/layouts/command-palette")).CommandPalette,
}))
// Nobody sees it. If its code does not come, the pages go on without it: the camera and the next visit send as well.
const WaitingSender = lazy(() =>
  import("@/features/backstage/waiting-sender").catch(() => ({
    default: () => null,
  }))
)
const AnswerSender = lazy(() =>
  import("@/pages/show/pictures/sort/answer-sender").catch(() => ({
    default: () => null,
  }))
)
const PictureDock = lazy(async () => ({
  default: (await loadDock()).PictureDock,
}))

/** What a route can ask of the shell, in its `handle`. */
export interface ShellHandle {
  /** The whole phone screen: practising, planning a rehearsal. */
  focus?: boolean
  /** false: no room for the picture that stays open from page to page. */
  dock?: boolean
}

/** The signed-in shell: sidebar on md+, top bar and bottom navigation on phones. */
export function AppLayout() {
  const t = useTexts()
  const dispatch = useAppDispatch()
  const activeWorkspaceId = useAppSelector(
    (state) => state.appState.activeWorkspaceId
  )
  const { workspaceId, memberId } = useSession()
  const matches = useMatches() as UIMatch<unknown, ShellHandle | undefined>[]
  const focus = matches.some((match) => match.handle?.focus)
  const hasDock = matches.every((match) => match.handle?.dock !== false)
  const pictureDock = useDockState()
  const hasWaited = useHasWaited()
  /** This layout is new after each visit of the sorting page. */
  const [hasAnswers] = useState(() => showsWaiting().length > 0)
  const isOnline = useOnline()
  /** Then the dock is a window in the corner in which the assistant opens. */
  const isWindow = useMediaQuery("(48rem <= width < 64rem)")
  const [search, setSearch] = useState({ open: false, used: false })
  const openSearch = () => setSearch({ open: true, used: true })
  const [assistant, setAssistant] = useState({ open: false, used: false })
  const openAssistant = (open: boolean) => setAssistant({ open, used: true })
  const ask = {
    asking: assistant.open,
    onAsk: () => openAssistant(!assistant.open),
  }

  useRealtime(workspaceId ?? undefined, memberId ?? undefined)

  useEffect(() => {
    if (workspaceId && activeWorkspaceId !== workspaceId)
      dispatch(workspaceSelected(workspaceId))
  }, [workspaceId, activeWorkspaceId, dispatch])

  useEffect(() => {
    const goOnline = () => dispatch(onlineChanged(true))
    const goOffline = () => dispatch(onlineChanged(false))
    window.addEventListener("online", goOnline)
    window.addEventListener("offline", goOffline)
    return () => {
      window.removeEventListener("online", goOnline)
      window.removeEventListener("offline", goOffline)
    }
  }, [dispatch])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey))
        return
      event.preventDefault()
      setSearch((current) => ({ open: !current.open, used: true }))
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <PictureDockContext value={pictureDock}>
      <FillFreeTime>
        <div className="flex min-h-svh">
          <a
            href="#main"
            className="sr-only z-50 rounded-full bg-foreground px-4 py-2 font-semibold text-background focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          >
            {t.frame.skipToContent}
          </a>
          <AppSidebar onSearch={openSearch} {...ask} />
          <div className="flex min-w-0 flex-1 flex-col">
            {!focus && <AppHeader onSearch={openSearch} />}
            <main
              id="main"
              tabIndex={-1}
              className={cn(
                "min-w-0 flex-1 outline-none",
                !focus && "max-md:pb-14"
              )}
            >
              <Outlet />
            </main>
            <OfflineBanner hasNav={!focus} />
          </div>
          {pictureDock.docked && (
            <Suspense>
              <PictureDock
                isFocus={focus}
                isHidden={!hasDock || (assistant.open && isWindow)}
              />
            </Suspense>
          )}
          {!focus && <BottomNav {...ask} />}
          <AssistantDock panel={assistant} onOpenChange={openAssistant} />
          {search.used && (
            <Suspense>
              <CommandPalette
                open={search.open}
                onOpenChange={(open) => setSearch({ open, used: true })}
              />
            </Suspense>
          )}
          {hasWaited && (
            <Suspense>
              <WaitingSender />
            </Suspense>
          )}
          {hasAnswers && isOnline && (
            <Suspense>
              <AnswerSender />
            </Suspense>
          )}
        </div>
      </FillFreeTime>
    </PictureDockContext>
  )
}

export default AppLayout
