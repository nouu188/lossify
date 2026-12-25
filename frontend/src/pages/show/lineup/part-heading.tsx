import { X } from "lucide-react"

import type { SongDto } from "@/contracts/api"
import { isSecondClick } from "@/lib/second-click"
import { cn } from "@/lib/utils"
import { comeIntoView } from "@/pages/show/lineup/come-into-view"
import { usesOf } from "@/pages/show/lineup/part-columns"
import { useTexts } from "@/texts"

/**
 * The name over a column, and the way to remove it. The mark behind it shows while the pointer is in this section
 * of the table, on a touch screen always, and always on a column that was only opened: whoever opened it looks for the way
 * back.
 */
export function PartHeading({
  name,
  songs,
  isOpened,
  onlyPointer,
  onRemove,
}: {
  name: string
  /** The setlist. */
  songs: SongDto[]
  isOpened: boolean
  /** The same heading again, further down: neither a tab stop nor read out. */
  onlyPointer: boolean
  onRemove: (name: string) => void
}) {
  const words = useTexts("show").lineup.removePart
  return (
    <button
      type="button"
      aria-label={words.button({
        part: name,
        songs: usesOf(songs, name).length,
      })}
      tabIndex={onlyPointer ? -1 : undefined}
      // Hidden from screen readers, so the focus stays out of it.
      onMouseDown={onlyPointer ? (event) => event.preventDefault() : undefined}
      onFocus={comeIntoView}
      onClick={(event) => {
        // The next column is under the pointer once this one has closed.
        if (!isSecondClick(event)) onRemove(name)
      }}
      className="group/heading relative flex w-full items-end rounded-md px-1.5 py-1 text-left hover:bg-muted hover:text-foreground pointer-coarse:min-h-11"
    >
      <span>
        {name}
        {/* No wider than the name alone, and always behind its last word. */}
        <span className="relative inline-block w-0" aria-hidden="true">
          <X
            className={cn(
              "absolute -bottom-px left-0.5 size-3.5 opacity-0 group-hover/heading:opacity-100 group-hover/section:opacity-75 group-focus-visible/heading:opacity-100 pointer-coarse:opacity-75",
              isOpened && "opacity-75"
            )}
          />
        </span>
      </span>
    </button>
  )
}
