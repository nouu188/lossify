import type { ReactNode } from "react"

import type { Cover } from "@/contracts/api"
import { CoverArt } from "@/components/shared/cover-art"
import { cn } from "@/lib/utils"

/**
 * A whole printed cover: title in the reserved band on top, drawing below. The band grows with the title,
 * so a long Vietnamese title never runs over the art.
 */
export function SheetCover({
  cover,
  title,
  meta,
  titleAs: Title = "h3",
  className,
}: {
  cover: Cover
  title: string
  /** One line under the title, e.g. the artist or the date. */
  meta?: ReactNode
  titleAs?: "h2" | "h3" | "p"
  className?: string
}) {
  return (
    <div
      data-ink={cover.ink}
      className={cn(
        "@container flex aspect-[5/7] flex-col overflow-hidden rounded-cover ink-field",
        className
      )}
    >
      <div className="px-[7cqw] pt-[7cqw] pb-1">
        <Title className="line-clamp-3 pb-0 font-poster text-[clamp(1.125rem,11.5cqw,2.5rem)] leading-[1.12]">
          {title}
        </Title>
        {meta && (
          <p className="mt-0.5 truncate text-[clamp(0.75rem,6cqw,1rem)] font-medium">
            {meta}
          </p>
        )}
      </div>
      <CoverArt cover={cover} className="min-h-0 w-full flex-1" />
    </div>
  )
}
