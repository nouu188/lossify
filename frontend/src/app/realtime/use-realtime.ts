import { useEffect } from "react"

import type { MeDto, WireEvent } from "@/contracts/api"
import { api, catchUp, TAB_ID } from "@/app/api/base-api"
import { dropEarlyResponses } from "@/app/api/early-response"
import {
  RESYNC_TAGS,
  SLOW_TAGS,
  tagsFor,
  type InvalidateTag,
} from "@/app/api/tags"
import { useAppDispatch } from "@/app/hooks"
import {
  onlineChanged,
  sessionEnded,
} from "@/features/app-state/app-state-slice"

/** The same number is on the server (realtime.hub.ts). */
const HEARTBEAT_MS = 10_000
/** Wi-Fi that hangs closes nothing, it only goes quiet. After this long without a sign the tab opens a new stream. */
const SILENCE_MS = HEARTBEAT_MS + 6_000
/** A new stream has to say hello by then, or there is no connection. */
const ANSWER_MS = 8_000
const MAX_RETRY_MS = 12_000
const HIDDEN_GRACE_MS = 60_000
/** Events often come in groups. What they touch loads again once, this long after the first one. */
const COALESCE_MS = 200
const COALESCE_SLOW_MS = 4_000

/**
 * One SSE stream per visible tab. Events are invalidation-only:
 * they tell RTK Query which tags to refetch, never carry data.
 */
export function useRealtime(
  workspaceId: string | undefined,
  memberId: string | undefined
) {
  const dispatch = useAppDispatch()

  useEffect(() => {
    if (!workspaceId || !memberId) return

    let es: EventSource | null = null
    let attempt = 0
    let disposed = false
    let retryT: number | undefined
    let hideT: number | undefined
    let dogT: number | undefined
    /** The stream that is open now has said hello. */
    let isAnswered = false

    const collect = (ms: number) => {
      const pending = new Map<string, InvalidateTag>()
      let timer: number | undefined
      const flush = () => {
        timer = undefined
        // They are from before this change. What has used one already loads again now, and whatever opens later asks itself.
        dropEarlyResponses()
        dispatch(api.util.invalidateTags([...pending.values()]))
        pending.clear()
      }
      return {
        add(t: InvalidateTag) {
          pending.set(typeof t === "string" ? t : `${t.type}:${t.id}`, t)
          timer ??= window.setTimeout(flush, ms)
        },
        stop: () => window.clearTimeout(timer),
      }
    }
    const soon = collect(COALESCE_MS)
    const later = collect(COALESCE_SLOW_MS)
    const queue = (tags: InvalidateTag[]) => {
      for (const t of tags) (SLOW_TAGS.has(t) ? later : soon).add(t)
    }
    const armWatchdog = (ms = SILENCE_MS) => {
      window.clearTimeout(dogT)
      dogT = window.setTimeout(onSilence, ms)
    }
    function onSilence() {
      const wasAlive = isAnswered
      close()
      // Shown again, the tab opens a stream by itself.
      if (document.hidden) return
      if (wasAlive) return open()
      dispatch(onlineChanged(false))
      scheduleRetry()
    }

    function open() {
      if (disposed || es || document.hidden) return
      isAnswered = false
      es = new EventSource(
        `/api/events?workspaceId=${encodeURIComponent(workspaceId!)}&tab=${TAB_ID}`
      )
      armWatchdog(ANSWER_MS)
      es.addEventListener("hello", () => {
        attempt = 0
        isAnswered = true
        armWatchdog()
        dispatch(onlineChanged(true))
        queue(RESYNC_TAGS)
      })
      es.addEventListener("ping", () => armWatchdog())
      es.addEventListener("change", (message) => {
        armWatchdog()
        const event = JSON.parse(
          (message as MessageEvent<string>).data
        ) as WireEvent
        if (!event.yours) queue(tagsFor(event, memberId!))
      })
      es.onerror = () => {
        // CONNECTING means the browser is retrying by itself.
        if (es?.readyState === EventSource.CLOSED) {
          close()
          scheduleRetry()
        }
      }
    }

    function close() {
      es?.close()
      es = null
      window.clearTimeout(dogT)
    }

    function reconnectNow() {
      close()
      open()
    }

    function scheduleRetry() {
      window.clearTimeout(retryT)
      const delay =
        Math.min(MAX_RETRY_MS, 1000 * 2 ** attempt++) * (0.5 + Math.random())
      retryT = window.setTimeout(async () => {
        // A hidden tab does not poll. visibilitychange reopens the stream (and resyncs) when it is shown.
        if (disposed || document.hidden) return
        const response = await fetch("/api/me", {
          credentials: "same-origin",
          signal: AbortSignal.timeout(ANSWER_MS),
        }).catch(() => null)
        // The network came back meanwhile, and with it a stream.
        if (disposed || es) return
        if (!response) {
          dispatch(onlineChanged(false))
          return scheduleRetry()
        }
        try {
          if (response.status === 401) {
            dispatch(sessionEnded())
            return
          }
          // Taken out of the club while nothing was open to say so: the page finds out by loading itself again.
          const me = response.ok
            ? ((await response.json()) as MeDto | null)
            : null
          if (me && !me.memberships.some((m) => m.memberId === memberId)) {
            dispatch(catchUp())
            return
          }
        } catch {
          // Not an answer of the server: the stream finds out.
        }
        if (disposed || document.hidden) return
        open()
        if (!es) scheduleRetry()
      }, delay)
    }

    const onVisibility = () => {
      if (document.hidden) {
        hideT = window.setTimeout(close, HIDDEN_GRACE_MS)
      } else {
        window.clearTimeout(hideT)
        open() // hello → resync covers anything missed
      }
    }
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) open()
    }

    open()
    document.addEventListener("visibilitychange", onVisibility)
    window.addEventListener("online", reconnectNow)
    window.addEventListener("pagehide", close) // keeps the page bfcache-eligible
    window.addEventListener("pageshow", onPageShow)

    return () => {
      disposed = true
      close()
      soon.stop()
      later.stop()
      window.clearTimeout(retryT)
      window.clearTimeout(hideT)
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("online", reconnectNow)
      window.removeEventListener("pagehide", close)
      window.removeEventListener("pageshow", onPageShow)
    }
  }, [workspaceId, memberId, dispatch])
}
