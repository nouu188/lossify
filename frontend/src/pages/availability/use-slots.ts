import { useMemo, useRef, useState } from "react"

import {
  availabilityApi,
  useChangeFreeTimeMutation,
  useListSlotsQuery,
} from "@/app/api/endpoints/availability"
import { useAppDispatch } from "@/app/hooks"
import { useSession } from "@/app/session/use-session"
import type { PersonRefDto, RangeQuery } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import {
  applyChange,
  blocksToWrite,
  type FreeTimeChange,
  type Interval,
  joinChanges,
  subtractIntervals,
} from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { notify } from "@/lib/notify"
import { isApiError, mayWorkLater, problemMessage } from "@/lib/problem"
import {
  inPieces,
  toInterval,
  weeksToFill,
} from "@/pages/availability/free-hours"
import { textsNow } from "@/texts"

const toBody = ({ start, end }: Interval) => ({
  startsAt: new Date(start).toISOString(),
  endsAt: new Date(end).toISOString(),
})

const cut = ({ add, remove }: FreeTimeChange): FreeTimeChange => ({
  add: add.flatMap(inPieces),
  remove: remove.flatMap(inPieces),
})

/** The first of the waiting edits as one change, as many as go into one request. */
function foldEdits(edits: FreeTimeChange[]) {
  let folded: FreeTimeChange = { add: [], remove: [] }
  let count = 0
  for (const edit of edits) {
    const next = joinChanges(folded, edit)
    const { add, remove } = cut(next)
    const most = Math.max(add.length, remove.length)
    if (count > 0 && most > LIMITS.freeTimeRangesPerChange) break
    folded = next
    count++
  }
  return { count, change: cut(folded) }
}

/** The server refuses all of it for one time that is over, and one can end while it waits here. */
function stillAhead({ add, remove }: FreeTimeChange): FreeTimeChange {
  const now = Date.now()
  const isAhead = ({ end }: Interval) => end > now
  return { add: add.filter(isAhead), remove: remove.filter(isAhead) }
}

interface Edit extends FreeTimeChange {
  /** It could not be saved. */
  onLost?: () => void
}

/**
 * What could not be saved, as long as a message offers to try again: one for each person, however often it fails, so
 * that "Try again" takes all of it along. Whatever is marked after it is the later word about
 * the same hours, and "Try again" must not take that back. Not in the hook: the message is there longer than the page.
 */
const unsaved = new Map<
  string,
  { edits: FreeTimeChange[]; close: () => void }
>()

/** These hours have been marked again, or cleared. */
function forgetUnsaved(memberId: string, { add, remove }: FreeTimeChange) {
  const lost = unsaved.get(memberId)
  if (!lost) return
  const hours = [...add, ...remove]
  lost.edits = lost.edits
    .map((edit) => ({
      add: subtractIntervals(edit.add, hours),
      remove: subtractIntervals(edit.remove, hours),
    }))
    .filter(({ add, remove }) => add.length + remove.length > 0)
  if (lost.edits.length === 0) lost.close()
}

/**
 * For the page around the panel: whether the reader's own free time is still on its way. When it comes the weeks get
 * their ticks and the board its half hours, and everything below would move.
 */
export function useFreeTimeLoading() {
  const { workspaceId, memberId } = useSession()
  const { timeZone } = useFormat()
  const now = useNow()
  return useListSlotsQuery(
    {
      wid: workspaceId ?? "",
      memberId: memberId ?? "",
      ...weeksToFill(timeZone, now),
    },
    { skip: !memberId }
  ).isLoading
}

/**
 * Free time, the reader's own or that of a `person` they fill it in for, edited as if it were local. Edits show at once
 * and are saved one request at a time, so someone can tap as fast as they like. An edit stays applied until the server's
 * own list contains it. Saving goes on when the page or sheet is gone.
 */
export function useSlots(range: RangeQuery, person?: PersonRefDto) {
  const { workspaceId, memberId } = useSession()
  const whose = {
    wid: workspaceId ?? "",
    memberId: person?.memberId ?? memberId ?? "",
  }
  const args = { ...whose, ...range }
  const query = useListSlotsQuery(args, { skip: !memberId })
  const dispatch = useAppDispatch()
  const [changeFreeTime] = useChangeFreeTimeMutation()

  const queue = useRef<Edit[]>([])
  /** Saved, but not in a list of the server yet. */
  const unread = useRef<FreeTimeChange[]>([])
  const busy = useRef(false)
  const [shown, setShown] = useState({
    edits: [] as FreeTimeChange[],
    /** Only until a list comes that is newer than this. */
    until: Infinity,
  })
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle")

  const isRead = (query.fulfilledTimeStamp ?? 0) > shown.until
  const slots = useMemo(
    () =>
      (isRead ? [] : shown.edits).reduce(
        applyChange,
        (query.data?.slots ?? []).map(toInterval)
      ),
    [query.data, shown.edits, isRead]
  )

  const show = (until = Infinity) =>
    setShown({ edits: [...unread.current, ...queue.current], until })

  const load = async () => {
    const { slots } = await dispatch(
      availabilityApi.endpoints.listSlots.initiate(args, {
        subscribe: false,
        forceRefetch: true,
      })
    ).unwrap()
    return slots.map(toInterval)
  }

  const read = async () => {
    const saved = await load()
    const { gone, come } = blocksToWrite(
      saved,
      unread.current.reduce(applyChange, saved)
    )
    // That answer may be of a refresh that started before the last request finished.
    if (gone.length + come.length > 0) await load()
    unread.current = []
  }

  const send = ({ add, remove }: FreeTimeChange) =>
    changeFreeTime({
      ...whose,
      body: { add: add.map(toBody), remove: remove.map(toBody) },
    })

  const save = async () => {
    if (busy.current) return
    busy.current = true
    setStatus("saving")
    // Whoever closes the tab has only this moment left. If they come back, all of it is sent once more, which is no harm.
    const sendRest = () => {
      if (document.visibilityState === "visible") return
      const rest = stillAhead(foldEdits(queue.current).change)
      if (rest.add.length + rest.remove.length > 0) void send(rest)
    }
    document.addEventListener("visibilitychange", sendRest)
    try {
      while (queue.current.length > 0) {
        const { count, change } = foldEdits(queue.current)
        const ahead = stillAhead(change)
        if (ahead.add.length + ahead.remove.length > 0) {
          await send(ahead).unwrap()
          unread.current = [...unread.current, ahead]
        }
        queue.current = queue.current.slice(count)
        // It is saved, also when the list does not come now.
        if (queue.current.length === 0 && unread.current.length > 0)
          await read().catch(() => undefined)
      }
      setStatus("saved")
    } catch (error) {
      const failed = queue.current
      queue.current = []
      for (const { onLost } of failed) onLost?.()
      const before = mayWorkLater(error) && unsaved.get(whose.memberId)
      const lost = {
        edits: before ? [...before.edits, ...failed] : failed,
        close: () => {},
      }
      const t = textsNow().freeTime
      const what = {
        name: person?.name ?? null,
        changes: lost.edits.length,
      }
      const message =
        isApiError(error) && error.offline
          ? t.offline(what)
          : problemMessage(error, t.notSaved(what))
      const retry = () => {
        // The button can be pressed a second time while the message fades.
        const { edits } = lost
        lost.edits = []
        for (const edit of edits) change(edit)
      }
      // A toast, because the board is taller than a phone: a message above it would be out of sight.
      if (mayWorkLater(error)) {
        if (before) before.close()
        unsaved.set(whose.memberId, lost)
        lost.close = notify.error(message, {
          retry,
          // The message before it goes while this one comes.
          onClose: () =>
            unsaved.get(whose.memberId) === lost &&
            unsaved.delete(whose.memberId),
        })
      } else notify.error(message)
      setStatus("idle")
    } finally {
      document.removeEventListener("visibilitychange", sendRest)
      busy.current = false
      show(Date.now())
    }
  }

  /** `onLost`: when it could not be saved. */
  const change = (next: FreeTimeChange, onLost?: () => void) => {
    forgetUnsaved(whose.memberId, next)
    queue.current = [...queue.current, { ...next, onLost }]
    show()
    void save()
  }

  return {
    slots,
    /** What others have changed, as the server knows it: `edits` are not in it yet. */
    help: query.data?.help ?? null,
    isReady: query.data !== undefined,
    /** Not while it is asked for again. */
    error: query.isError ? query.error : undefined,
    refetch: query.refetch,
    change,
    status,
  }
}
