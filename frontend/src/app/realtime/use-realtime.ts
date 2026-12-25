import { useEffect } from "react"

import type { LastEventDto, MeDto, WireEvent } from "@/contracts/api"
import { EVENTS_ASK_MS, EVENTS_BYE } from "@/contracts/constants"
import { api, catchUp, TAB_ID } from "@/app/api/base-api"
import { dropEarlyResponses } from "@/app/api/early-response"
import { hasSeenAll } from "@/app/api/last-event"
import {
  heard,
  isFromProxy,
  look,
  starts,
  untilAwake,
} from "@/app/api/server-watch"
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
  streamHeard,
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
/** Some answers change with the clock and not with an event: "next rehearsal". After this long a new stream loads all. */
const OLD_MS = 30 * 60_000
/** So many streams without a first word, while the server answers everything else: something in between holds them back. */
const HELD_BACK = 2

/**
 * One SSE stream per visible tab. Events are invalidation-only:
 * they tell RTK Query which tags to refetch, never carry data.
 * Every event has the id of the last change on the server. A stream that says good-bye, or that this tab closed itself, and
 * whose follower begins with the same id has missed nothing.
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
    let askT: number | undefined
    /** The stream that is open now has said hello. */
    let isAnswered = false
    /** The last id that this tab has heard. null: it may have missed something. */
    let known: string | null = null
    let loadedAt = 0
    let heldBack = 0
    const gone = new AbortController()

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
    /** Everything that an event can touch loads again, unless nothing has happened since `known`. */
    const arrivedAt = (id: string) => {
      const loadAll = () => {
        loadedAt = Date.now()
        queue(RESYNC_TAGS)
      }
      if (id && known === null && hasSeenAll(id, loadAll)) {
        known = id
        loadedAt = Date.now()
        return
      }
      const isMissed = !id || id !== known || Date.now() - loadedAt > OLD_MS
      known = id || null
      if (isMissed) loadAll()
    }
    const armWatchdog = (ms = SILENCE_MS) => {
      window.clearTimeout(dogT)
      dogT = window.setTimeout(onSilence, ms)
    }
    async function onSilence() {
      const wasAlive = isAnswered
      close()
      // Shown again, the tab opens a stream by itself.
      if (document.hidden) return
      if (wasAlive) {
        known = null
        return open()
      }
      const began = Date.now() - ANSWER_MS
      const found = await look()
      if (disposed || es || document.hidden) return
      if (found === "offline") {
        dispatch(onlineChanged(false))
        scheduleRetry()
      } else if (found === "starting") void waitForServer(began)
      else if (++heldBack < HELD_BACK) open()
      else void askForLast()
    }

    /** The server is starting: the next stream opens as soon as it is there. */
    async function waitForServer(began = Date.now()) {
      starts(began)
      const outcome = await untilAwake(gone.signal)
      if (disposed || es || document.hidden) return
      if (outcome === "awake") open()
      else {
        dispatch(onlineChanged(false))
        scheduleRetry()
      }
    }

    /** No stream gets through. Then this tab asks now and then whether anything has changed. */
    async function askForLast() {
      window.clearTimeout(askT)
      if (disposed || es || document.hidden) return
      askT = window.setTimeout(() => void askForLast(), EVENTS_ASK_MS)
      const response = await fetch(
        `/api/events/last?workspaceId=${encodeURIComponent(workspaceId!)}`,
        {
          credentials: "same-origin",
          signal: AbortSignal.timeout(ANSWER_MS),
        }
      ).catch(() => null)
      if (disposed || es) return
      if (!response || isFromProxy(response)) {
        window.clearTimeout(askT)
        return scheduleRetry()
      }
      heard()
      dispatch(onlineChanged(true))
      if (response.status === 401) return void dispatch(sessionEnded())
      if (response.status === 403 || response.status === 404) {
        window.clearTimeout(askT)
        return void dispatch(catchUp())
      }
      const last = (await response
        .json()
        .catch(() => null)) as LastEventDto | null
      if (response.ok && typeof last?.id === "string") arrivedAt(last.id)
    }

    const listen = (
      type: string,
      then?: (message: MessageEvent<string>) => void
    ) =>
      es!.addEventListener(type, (event) => {
        const message = event as MessageEvent<string>
        armWatchdog()
        heard()
        if (type !== "hello" && message.lastEventId) known = message.lastEventId
        then?.(message)
      })

    function open() {
      if (disposed || es || document.hidden) return
      window.clearTimeout(askT)
      isAnswered = false
      es = new EventSource(
        `/api/events?workspaceId=${encodeURIComponent(workspaceId!)}&tab=${TAB_ID}`
      )
      armWatchdog(ANSWER_MS)
      listen("hello", ({ lastEventId }) => {
        attempt = 0
        heldBack = 0
        isAnswered = true
        dispatch(streamHeard(true))
        arrivedAt(lastEventId)
      })
      listen("ping")
      listen("change", ({ data }) => {
        const event = JSON.parse(data) as WireEvent
        if (!event.yours) queue(tagsFor(event, memberId!))
      })
      // Its time was over. Nothing is wrong, and nothing is missed.
      listen(EVENTS_BYE, reconnectNow)
      es.onerror = () => {
        dispatch(streamHeard(false))
        // The server ends the stream of somebody whose role has changed, so what follows loads everything.
        if (isAnswered) known = null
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
      dispatch(streamHeard(false))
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
          const began = Date.now() - ANSWER_MS
          const found = await look()
          if (disposed || es) return
          if (found === "starting") return void waitForServer(began)
          if (found === "offline") dispatch(onlineChanged(false))
          return scheduleRetry()
        }
        if (isFromProxy(response)) return void waitForServer()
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
        // Perhaps streams get through by now. One more try, not two.
        heldBack = Math.min(heldBack, HELD_BACK - 1)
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
      gone.abort()
      close()
      soon.stop()
      later.stop()
      window.clearTimeout(retryT)
      window.clearTimeout(hideT)
      window.clearTimeout(askT)
      document.removeEventListener("visibilitychange", onVisibility)
      window.removeEventListener("online", reconnectNow)
      window.removeEventListener("pagehide", close)
      window.removeEventListener("pageshow", onPageShow)
    }
  }, [workspaceId, memberId, dispatch])
}
