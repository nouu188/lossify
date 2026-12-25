import { Check, ImageOff } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { drivePicture } from "@/contracts/links"
import type { WayOut } from "@/hooks/use-way-back"
import { SortBar } from "@/pages/show/pictures/sort/sort-bar"
import { SortFrame } from "@/pages/show/pictures/sort/sort-frame"
import { useSortKeys } from "@/pages/show/pictures/sort/sort-keys"
import {
  back,
  before,
  chosenOf,
  countOf,
  isFull,
  mark,
  type Item,
} from "@/pages/show/pictures/sort/sorting"
import type { Flow } from "@/pages/show/pictures/sort/use-sorting"
import { useTexts } from "@/texts"

/** The buttons stand where "Choose" was a moment ago. */
const SETTLED_MS = 800

/** After forty pictures: which of the chosen ones are the best. Never required. */
export function SortEnd({
  flow,
  pictures,
  isInShow,
  title,
  way,
  wayOn,
  width,
  offline,
}: {
  flow: Flow
  /** In all of the show. */
  pictures: number
  isInShow: boolean
  title: string
  way: WayOut
  /** Once all are seen: to the chosen ones, or Home for people who are not in the show. */
  wayOn: WayOut
  /** Of the pictures that were just on the screen: the same ones load nothing again. */
  width: number
  offline: string | null
}) {
  const { sort } = useTexts("pictures")
  const t = sort.page
  const { sorting, go, flush, isAsking, goOn, left, waits } = flow
  const [isSettled, setSettled] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
    const timer = setTimeout(() => setSettled(true), SETTLED_MS)
    return () => clearTimeout(timer)
  }, [])

  const { seen, lost } = countOf(sorting)
  const chosen = chosenOf(sorting)
  // What the server said last holds only once it has everything.
  const isDone = !waits && left === 0
  const isOff = !isSettled || isAsking
  const actions = {
    back: {
      isOff: isOff || before(sorting) === null,
      onPress: () => go(back),
    },
    first: isDone ? undefined : { isOff, onPress: way.leave },
    second: { isOff, onPress: isDone ? wayOn.leave : goOn },
  }
  useSortKeys(actions)
  const says = () => {
    if (offline) return offline
    if (waits) return null
    return isDone ? `${sort.is.done(pictures)} ${t.thanks}` : t.stillLeft(left)
  }

  return (
    <SortFrame
      title={title}
      way={way}
      bar={
        <SortBar
          back={actions.back}
          first={actions.first && { ...actions.first, label: t.later }}
          second={{
            ...actions.second,
            label: !isDone ? t.goOn : isInShow ? t.seeChosen : t.goHome,
          }}
        />
      }
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2 lying:row-span-2">
        <div className="mx-auto max-w-[55rem]">
          <p className="text-sm text-muted-foreground">{title}</p>
          <h1
            ref={heading}
            tabIndex={-1}
            className="font-poster text-section outline-none"
          >
            {t.end(seen)}
          </h1>
          {lost > 0 && <p className="mt-1 text-pretty">{t.lost(lost)}</p>}
          <p className="mt-1 text-pretty">
            {chosen.length > 0 ? t.pickBest(chosen.length) : t.noneChosen}
          </p>
          {/* Over the pictures: under forty of them nobody would see it. */}
          <p
            role="status"
            className="mt-1 min-h-lh text-sm text-pretty text-muted-foreground"
          >
            {says()}
          </p>
          {chosen.length > 0 && (
            // On a phone two in a row, so that everybody can see them well enough to compare.
            <ul className="mt-3 grid grid-cols-2 gap-1 lg:grid-cols-4 lg:gap-2 lying:grid-cols-4">
              {chosen.map((item) => (
                <li key={item.driveId}>
                  <Tile
                    item={item}
                    width={width}
                    label={t.place({
                      at: sorting.items.indexOf(item) + 1,
                      all: sorting.items.length,
                    })}
                    isOff={item.answer !== "best" && isFull(sorting)}
                    onPress={() => {
                      go((state) => mark(state, item.at))
                      flush()
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </SortFrame>
  )
}

/** Whole, not cut: what counts may be at its edge. */
function Tile({
  item: { driveId, answer },
  width,
  label,
  isOff,
  onPress,
}: {
  item: Item
  width: number
  label: string
  isOff: boolean
  onPress: () => void
}) {
  const [isLost, setLost] = useState(false)
  const isBest = answer === "best"
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isBest}
      aria-disabled={isOff || undefined}
      onClick={isOff ? undefined : onPress}
      className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-cover bg-muted"
    >
      {isLost ? (
        <ImageOff className="size-6 text-muted-foreground" aria-hidden="true" />
      ) : (
        <img
          alt=""
          src={drivePicture(driveId, width)}
          crossOrigin="anonymous"
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setLost(true)}
          className="absolute inset-0 size-full object-contain"
        />
      )}
      {isBest && (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-cover border-3 border-primary"
          />
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full bg-primary text-primary-foreground"
          >
            <Check className="size-4.5" />
          </span>
        </>
      )}
    </button>
  )
}
