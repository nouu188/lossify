import { useEffect, useRef } from "react"

import { cn } from "@/lib/utils"
import type { Section } from "@/pages/song/practice/loop"
import { useTexts } from "@/texts"

/** The marked parts of the song: one tap jumps there. */
export function PartChips({
  sections,
  current,
  onPick,
}: {
  sections: Section[]
  current: Section | undefined
  onPick: (section: Section) => void
}) {
  const { practice } = useTexts("show")
  const list = useRef<HTMLUListElement>(null)
  const currentId = current?.id
  // On a phone the row is longer than the screen: keep the part being played in view, without moving the page.
  useEffect(() => {
    const row = list.current
    const chip = row?.querySelector<HTMLElement>("[aria-current]")
    if (row && chip)
      row.scrollLeft =
        chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2
  }, [currentId])

  if (sections.length === 0) return null
  return (
    <ul
      ref={list}
      aria-label={practice.parts}
      className="relative -mx-5 scrollbar-none flex gap-1.5 overflow-x-auto scroll-smooth px-5 @2xl:mx-0 @2xl:flex-wrap @2xl:px-0"
    >
      {sections.map((section) => (
        <li key={section.id} className="shrink-0">
          <button
            type="button"
            aria-current={currentId === section.id || undefined}
            onClick={() => onPick(section)}
            className={cn(
              "min-h-9 rounded-full px-3.5 text-sm font-semibold transition-colors duration-(--duration-fast) pointer-coarse:min-h-11",
              currentId === section.id
                ? "bg-on-ink text-ink"
                : "bg-[color-mix(in_srgb,var(--ink),black_12%)] hover:bg-[color-mix(in_srgb,var(--ink),black_20%)]"
            )}
          >
            {section.label}
          </button>
        </li>
      ))}
    </ul>
  )
}
