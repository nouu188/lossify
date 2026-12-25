import { X } from "lucide-react"
import { useLayoutEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import type { MemberDto } from "@/contracts/api"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** Everybody who is ticked, the latest first, each one tap away from not being it. Two lines, then "and 9 more". */
export function PickedPeople({
  people,
  onRemove,
  onClear,
}: {
  people: MemberDto[]
  onRemove: (id: string) => void
  onClear: () => void
}) {
  const t = useTexts("show")
  const words = t.people.add
  const list = useRef<HTMLUListElement>(null)
  const [showsAll, setShowsAll] = useState(false)
  /** How many names fit on two lines. */
  const [fitting, setFitting] = useState(people.length)
  const hidden = showsAll ? 0 : Math.max(0, people.length - fitting)

  useLayoutEffect(() => {
    const box = list.current
    if (!box) return
    const measure = () => {
      const names = [...box.children] as HTMLElement[]
      const lines = [...new Set(names.map((name) => name.offsetTop))]
      setFitting(
        lines.length <= 2
          ? names.length
          : names.filter((name) => name.offsetTop < lines[2]).length
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [people])

  if (people.length === 0) return null
  return (
    // Not with large text or a phone on its side: there the list needs the room, and it shows the ticks as well.
    <div className="flex items-end gap-2 [@media(height<36rem)]:hidden">
      <ul
        ref={list}
        aria-label={words.pickedLabel}
        className={cn(
          "relative flex min-w-0 flex-1 flex-wrap gap-1.5",
          showsAll
            ? "max-h-[30dvh] overflow-y-auto"
            : "max-h-19.5 overflow-hidden pointer-coarse:max-h-23.5"
        )}
      >
        {people.map((person, i) => (
          <li
            key={person.id}
            // Still measured, but out of reach for the keyboard as well.
            className={cn(
              "max-w-full transition-[opacity,scale] duration-(--duration-base) ease-(--ease-standard) starting:scale-90 starting:opacity-0",
              !showsAll && i >= fitting && "invisible"
            )}
          >
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={words.unpick(person)}
              onClick={() => onRemove(person.id)}
              className="relative h-9 max-w-full gap-1 pr-2 pl-3 font-medium pointer-coarse:after:absolute pointer-coarse:after:-inset-1"
            >
              <span className="truncate">{person.name}</span>
              <X aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex shrink-0 flex-col items-end">
        {(hidden > 0 || showsAll) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={showsAll}
            onClick={() => setShowsAll(!showsAll)}
          >
            {showsAll ? words.fewer : words.more(hidden)}
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={onClear}>
          {t.common.clear}
        </Button>
      </div>
    </div>
  )
}
