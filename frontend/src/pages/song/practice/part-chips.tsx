import { useEffect, useRef } from "react"

import type { SpaceMemberDto } from "@/contracts/api"
import { shortNames } from "@/lib/names"
import { cn } from "@/lib/utils"
import type { Section } from "@/pages/song/practice/loop"
import { useTexts } from "@/texts"

/** So many names fit beside the part. The rest is a number, and all of them are in the panel for marking. */
const NAMES = 2

/** The marked parts of the song, and who sings them: one tap jumps there. */
export function PartChips({
  sections,
  members,
  meId,
  current,
  onPick,
}: {
  sections: Section[]
  members: SpaceMemberDto[]
  meId: string | null
  current: Section | undefined
  onPick: (section: Section) => void
}) {
  const t = useTexts("show")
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
      aria-label={t.practice.parts}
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
            <Names names={shortNames(t, members, section.memberIds, meId)} />
          </button>
        </li>
      ))}
    </ul>
  )
}

function Names({ names }: { names: string[] }) {
  if (names.length === 0) return null
  const more = names.length > NAMES ? ` +${names.length - NAMES}` : ""
  return (
    <>
      {" "}
      <span className="font-normal">
        {names.slice(0, NAMES).join(", ") + more}
      </span>
    </>
  )
}
