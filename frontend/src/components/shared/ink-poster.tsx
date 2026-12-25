import type { ReactNode } from "react"

import type { Cover } from "@/contracts/api"
import { CoverArt } from "@/components/shared/cover-art"
import { useFirstPrint } from "@/components/shared/use-first-print"
import { cn } from "@/lib/utils"

/** A small laptop: wide, but with little height to spare. */
const SHORT = {
  words: "md:[@media(height<50rem)]:pt-5",
  art: "md:[@media(height<50rem)]:min-h-0",
  footer: "md:[@media(height<50rem)]:pt-3 md:[@media(height<50rem)]:pb-5",
}

/**
 * An opened song sheet: words on the left leaf, the cover drawing on the right one, a fold between them.
 * The one big coloured surface of a page. Everything inside takes the cover's inks.
 * `footer` (the actions) runs across both leaves on phones, so buttons never have to squeeze next to the art.
 * `low` makes room for a page whose list matters more than its cover.
 * Narrower than 18rem (very large type on a phone) the drawing makes way, so no word has to break.
 */
export function InkPoster({
  cover,
  children,
  footer,
  low = false,
  className,
}: {
  cover: Cover
  children: ReactNode
  footer?: ReactNode
  low?: boolean
  className?: string
}) {
  const print = useFirstPrint(cover)
  return (
    <section
      data-ink={cover.ink}
      className={cn(
        "@container/poster grid grid-cols-[minmax(0,1fr)_clamp(0px,(100%-18rem)*999,30%)] grid-rows-[1fr_auto] overflow-hidden ink-field",
        className
      )}
    >
      <div
        className={cn(
          "flex min-w-0 flex-col justify-end p-5 wrap-anywhere @xl/poster:px-10 @xl/poster:pt-10",
          footer ? "@xl/poster:pb-0" : "@xl/poster:pb-10",
          low && SHORT.words
        )}
      >
        {children}
      </div>
      <div
        aria-hidden="true"
        className={cn(
          "bg-[color-mix(in_srgb,var(--ink),black_7%)] md:row-span-2",
          low ? `min-h-36 md:min-h-52 ${SHORT.art}` : "min-h-40 md:min-h-72"
        )}
      >
        {/* On a low poster the words set the height, not the square drawing. */}
        <CoverArt
          cover={cover}
          className={cn(
            "size-full bg-transparent",
            print,
            low && "h-0 min-h-full"
          )}
        />
      </div>
      {footer && (
        <div
          className={cn(
            "col-span-2 min-w-0 px-5 pt-4 pb-5 md:col-span-1 md:pt-0 @xl/poster:px-10 @xl/poster:pt-6 @xl/poster:pb-10",
            low && SHORT.footer
          )}
        >
          {footer}
        </div>
      )}
    </section>
  )
}
