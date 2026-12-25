import type { ReactNode } from "react"
import { Link } from "react-router-dom"

import type { Cover } from "@/contracts/api"
import { CoverThumb } from "@/components/shared/cover-thumb"
import { ToneShift } from "@/components/shared/tone-shift"
import { useCameFrom } from "@/hooks/use-way-back"
import { cn } from "@/lib/utils"

/**
 * One song in a list: cover, title in up to two lines over one line of detail, key on the right. On a phone the key stands
 * at the end of the title, so that the detail has the whole width. The whole row opens the song; `trailing` holds controls
 * that do something else.
 */
export function SongRow({
  to,
  cover,
  title,
  detail,
  tone,
  toneChange,
  number,
  trailing,
  keepCover = false,
  className,
}: {
  to: string
  cover: Cover
  title: string
  detail?: ReactNode
  /** null shows "No key"; leave it out where a missing key is no news. */
  tone?: string | null
  toneChange?: string | null
  /** Running-order number. */
  number?: number
  trailing?: ReactNode
  /** A button lies on the cover, so it stays with very large text too. */
  keepCover?: boolean
  className?: string
}) {
  const cameFrom = useCameFrom()
  return (
    <div className="@container/song">
      <div
        className={cn(
          // Very large text: the words wrap, the key and the controls move under them, and in the end the cover makes way.
          "group/row relative flex items-center gap-3 py-2 @max-[18rem]/song:flex-wrap @max-[18rem]/song:items-start @max-[18rem]/song:gap-y-0",
          className
        )}
      >
        {number !== undefined && (
          <span className="w-6 shrink-0 text-right text-sm text-muted-foreground @max-[18rem]/song:w-auto">
            {number}
          </span>
        )}
        <CoverThumb
          cover={cover}
          className={keepCover ? undefined : "@max-[12rem]/song:hidden"}
        />
        <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 @max-[18rem]/song:grid-cols-1 @max-[18rem]/song:wrap-break-word @max-[18rem]/song:[&_.truncate]:whitespace-normal @max-[18rem]/song:[&>a]:line-clamp-none">
          <Link
            to={to}
            state={cameFrom}
            className="col-start-1 row-start-1 line-clamp-2 font-semibold wrap-break-word group-hover/row:underline before:absolute before:inset-0 before:rounded-lg focus-visible:outline-none focus-visible:before:outline-2 focus-visible:before:outline-offset-2 focus-visible:before:outline-ring"
          >
            {title}
          </Link>
          {detail && (
            <div className="col-start-1 row-start-2 truncate text-sm text-muted-foreground @max-[28rem]/song:col-end-[-1]">
              {detail}
            </div>
          )}
          {tone !== undefined && (
            <ToneShift
              from={tone}
              to={toneChange}
              className={cn(
                "col-start-2 row-start-1 @max-[18rem]/song:col-start-1 @max-[18rem]/song:row-start-3 @max-[18rem]/song:justify-self-end @min-[28rem]/song:row-end-3 @min-[28rem]/song:self-center",
                tone || toneChange ? "text-base" : "text-sm"
              )}
            />
          )}
        </div>
        {trailing && (
          // Above the row's link, but only its controls take the tap. Anything else in here opens the song too.
          <div className="pointer-events-none relative z-1 flex shrink-0 items-center gap-1 @max-[18rem]/song:basis-full @max-[18rem]/song:justify-end [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
            {trailing}
          </div>
        )}
      </div>
    </div>
  )
}
