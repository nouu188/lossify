import { useEffect, useEffectEvent, useState } from "react"

import { drivePicture } from "@/contracts/links"

const WIDTHS = [800, 1200, 1600]
/** So many are on their way before somebody needs them. */
const AHEAD = 3
const LATE_MS = 15_000
const AGAIN_MS = 2000
/** One took so long: from then on smaller ones, and fewer ahead. */
const SLOW_MS = 3000
/** After it was painted. The second tap of a double tap would decide about a picture nobody has seen. */
const LOOK_MS = 250

interface Asked {
  width: number
  /** `pause`: it failed, and is asked for once more in a moment. */
  is: "asked" | "pause" | "here" | "lost"
  isAgain: boolean
  /** It took too long the first time. Not said of one that Google refuses at once: that is no matter of the network. */
  isLate?: boolean
}

const isThriftyNetwork = () => {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  return (
    connection?.saveData === true ||
    /2g|3g/.test(connection?.effectiveType ?? "")
  )
}
const widthFor = (isThrifty: boolean) => {
  const needed = window.innerWidth * window.devicePixelRatio
  return (
    (!isThrifty &&
      (WIDTHS.find((width) => width >= needed) ?? WIDTHS.at(-1))) ||
    WIDTHS[0]
  )
}

/**
 * The pictures of the sorting page: the one on the screen first, and once it is painted the next ones, so that they are
 * there when somebody answers. `now` and `last` are the ids on the screen and before it.
 */
export function usePicturesAhead(
  now: string | null,
  last: string | null,
  next: readonly string[]
) {
  const [asked, setAsked] = useState<Record<string, Asked>>({})
  const [isThrifty, setThrifty] = useState(isThriftyNetwork)
  const [readyFor, setReadyFor] = useState<string | null>(null)

  const is = now === null ? null : asked[now]?.is
  const isHere = is === "here"
  const ahead = next.slice(0, AHEAD)
  const drawn = [
    now,
    // The one before is kept for "Back". It is not loaded for that.
    last !== null && asked[last] ? last : null,
    // One that is on its way goes on, also while a slower one is on the screen.
    ...ahead.filter((id, i) => asked[id] || (isHere && (i < 1 || !isThrifty))),
  ].filter((id) => id !== null)

  const isKnown = drawn.every((id) => asked[id])
  if (!isKnown || Object.keys(asked).length > drawn.length) {
    const fresh: Asked = {
      width: widthFor(isThrifty),
      is: "asked",
      isAgain: false,
    }
    // What is not drawn any more is forgotten: when it comes back it has to load again.
    setAsked(Object.fromEntries(drawn.map((id) => [id, asked[id] ?? fresh])))
  }

  const set = (id: string, change: Partial<Asked>) =>
    setAsked((all) =>
      all[id] ? { ...all, [id]: { ...all[id], ...change } } : all
    )
  const lose = (id: string) =>
    set(id, { is: asked[id].isAgain ? "lost" : "pause" })

  // Only the one on the screen has to hurry: the others wait for each other.
  const loseNow = useEffectEvent(() => {
    if (!now) return
    set(now, { isLate: true })
    lose(now)
  })
  useEffect(() => {
    if (is !== "asked") return
    const slow = setTimeout(() => setThrifty(true), SLOW_MS)
    const late = setTimeout(() => loseNow(), LATE_MS)
    return () => {
      clearTimeout(slow)
      clearTimeout(late)
    }
  }, [now, is])

  const pausing = Object.keys(asked)
    .filter((id) => asked[id].is === "pause")
    .join(" ")
  useEffect(() => {
    if (!pausing) return
    const timer = setTimeout(
      () =>
        pausing
          .split(" ")
          .forEach((id) => set(id, { is: "asked", isAgain: true })),
      AGAIN_MS
    )
    return () => clearTimeout(timer)
  }, [pausing])

  useEffect(() => {
    if (!now || !isHere) return
    let timer: ReturnType<typeof setTimeout>
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setReadyFor(now), LOOK_MS)
    })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [now, isHere])

  return {
    is,
    /** Still not there after the first try, which took too long. */
    isLate: now !== null && !isHere && asked[now]?.isLate === true,
    /** Somebody has had the time to look at it. */
    isReady: now !== null && readyFor === now && isHere,
    width: widthFor(isThrifty),
    pictures: drawn.flatMap((id) => {
      const one = asked[id]
      if (!one || one.is === "pause" || one.is === "lost") return []
      return {
        id,
        /** Another one asks again. */
        key: `${id} ${one.isAgain}`,
        src: drivePicture(id, one.width),
        isNow: id === now,
        onArrived: () => set(id, { is: "here" }),
        onLost: () => lose(id),
      }
    }),
    /** Those that did not load are asked for anew. */
    tryAgain: () =>
      setAsked((all) =>
        Object.fromEntries(
          Object.entries(all).filter(
            ([, one]) => one.is !== "lost" && one.is !== "pause"
          )
        )
      ),
    /** For the one that takes so long. Its request has to end first: a new one would only join it. */
    startAnew: () =>
      now !== null &&
      set(now, { width: widthFor(isThrifty), is: "pause", isLate: false }),
  }
}
