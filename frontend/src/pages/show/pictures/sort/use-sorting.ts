import { useEffect, useEffectEvent, useReducer, useRef, useState } from "react"

import { api } from "@/app/api/base-api"
import {
  useNextPortionMutation,
  useSavePortionMutation,
} from "@/app/api/endpoints/picture-sort"
import { useAppDispatch } from "@/app/hooks"
import type { SortNextDto, SortSavedDto } from "@/contracts/api"
import { canBeSeen } from "@/pages/show/pictures/probe"
import { createSortQueue } from "@/pages/show/pictures/sort/sort-queue"
import {
  arrive,
  begin,
  chosenOf,
  newAnswers,
  type Sorting,
} from "@/pages/show/pictures/sort/sorting"

/** While somebody waits for pictures the server is asked again by itself. */
const ASK_AGAIN_MS: Partial<Record<SortNextDto["state"], number>> = {
  reading: 3000,
  busy: 20_000,
  closed: 20_000,
  stopped: 20_000,
  google: 60_000,
  empty: 60_000,
}

/** The pictures that this person has, and the way of their answers to the server. */
export function useSorting(spaceId: string) {
  const dispatch = useAppDispatch()
  const [askNext] = useNextPortionMutation()
  const [save] = useSavePortionMutation()
  const [, draw] = useReducer((n: number) => n + 1, 0)

  const [dto, setDto] = useState<SortNextDto | null>(null)
  const [failure, setFailure] = useState<{ error: unknown } | null>(null)
  const [isAsking, setAsking] = useState(true)
  const [sorting, setSorting] = useState<Sorting | null>(null)
  /** The same, for what comes later than the drawing it was asked from: a picture that has loaded, two quick taps. */
  const latest = useRef<Sorting | null>(null)
  /** Pictures that nobody has seen, as the server said last. */
  const [left, setLeft] = useState(0)
  /** The portion that somebody has just gone through: they get another one. */
  const after = useRef<string | undefined>(undefined)
  const portion = dto?.state === "portion" ? dto.id : null
  const askLater = failure || !dto ? undefined : ASK_AGAIN_MS[dto.state]

  const [queue] = useState(() =>
    createSortQueue({
      spaceId,
      send: (id, answers, isLeaving) =>
        save({ sid: spaceId, id, body: { answers }, isLeaving }).unwrap(),
      onChange: draw,
    })
  )

  const lastAsk = useRef(0)
  const ask = async () => {
    const id = ++lastAsk.current
    // What waits goes first. Where it cannot, the pictures come all the same, with these answers.
    await queue.flush()
    const answer = await askNext({
      sid: spaceId,
      body: { after: after.current },
    })
    if (id !== lastAsk.current) return
    setAsking(false)
    if (answer.error) return setFailure({ error: answer.error })
    const { data } = answer
    setFailure(null)
    setDto(data)
    setLeft(data.left)
    latest.current =
      data.state === "portion" ? begin(data.portion, queue.of(data.id)) : null
    setSorting(latest.current)
  }

  const start = useEffectEvent(() => void ask())
  const comeBack = useEffectEvent(() => {
    if (askLater) void ask()
    else if (queue.size() > 0) void queue.flush()
  })
  const onSaved = useEffectEvent((id: string, saved: SortSavedDto) => {
    setLeft(saved.left)
    // Too long ago, and somebody else has the rest. At the end there is no rest.
    if (!saved.isYours && id === portion && sorting?.now !== null) void ask()
  })
  const onGone = useEffectEvent((id: string) => {
    if (id === portion) void ask()
  })
  useEffect(() => {
    const stop = queue.start({
      onSaved: (id, saved) => onSaved(id, saved),
      onGone: (id) => onGone(id),
    })
    start()
    const onHidden = () => {
      if (document.visibilityState === "hidden") void queue.leave()
      else comeBack()
    }
    const onLeave = () => void queue.leave()
    document.addEventListener("visibilitychange", onHidden)
    window.addEventListener("pagehide", onLeave)
    return () => {
      document.removeEventListener("visibilitychange", onHidden)
      window.removeEventListener("pagehide", onLeave)
      stop()
      // The tab with the pictures hears nothing of what this one has changed.
      void queue
        .leave()
        .then(() =>
          dispatch(
            api.util.invalidateTags([{ type: "PictureSort", id: spaceId }])
          )
        )
    }
  }, [queue, dispatch, spaceId])

  useEffect(() => {
    if (!askLater) return
    const timer = setTimeout(() => {
      // Nobody waits in front of a page that they do not see.
      if (document.visibilityState === "visible") start()
    }, askLater)
    return () => clearTimeout(timer)
    // Each answer starts it anew.
  }, [askLater, dto])

  /** One step on. What it changed goes to the server. */
  const go = (step: (state: Sorting) => Sorting) => {
    const from = latest.current
    if (!from || !portion) return
    const to = step(from)
    if (to === from) return
    latest.current = to
    setSorting(to)
    queue.add(portion, newAnswers(from, to))
  }

  const isThrough = sorting?.now === null
  // At the end nothing comes that would show that the network is there: a look at pictures that loaded before does.
  const probes =
    isThrough && sorting.items.some((item) => item.isDoubtful)
      ? chosenOf(sorting)
          .map(({ driveId }) => driveId)
          .join(" ")
      : null
  const settle = useEffectEvent(() => go(arrive))
  useEffect(() => {
    if (probes === null) return
    let isWanted = true
    const look = probes
      ? canBeSeen(probes.split(" "))
      : Promise.resolve(window.navigator.onLine)
    void look.then((isThere) => isThere && isWanted && settle())
    return () => {
      isWanted = false
    }
  }, [probes])
  useEffect(() => {
    if (isThrough) void queue.flush()
  }, [isThrough, queue])

  return {
    dto,
    failure,
    isAsking,
    sorting,
    go,
    left,
    /** So many answers wait because the server cannot be reached. */
    held: queue.isHeldUp() ? queue.size() : 0,
    waits: queue.size() > 0,
    ask: () => {
      setAsking(true)
      void ask()
    },
    goOn: () => {
      if (portion) after.current = portion
      setAsking(true)
      void ask()
    },
    flush: () => void queue.flush(),
  }
}
/** While there is a portion. */
export type Flow = ReturnType<typeof useSorting> & { sorting: Sorting }
