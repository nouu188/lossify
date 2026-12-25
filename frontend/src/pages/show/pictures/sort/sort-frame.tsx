import type { ReactNode } from "react"

import { BackLink } from "@/components/shared/back-link"
import { PictureFrame } from "@/features/pictures/picture-frame"
import type { WayOut } from "@/hooks/use-way-back"
import { cn } from "@/lib/utils"
import { useEscape } from "@/pages/show/pictures/sort/sort-keys"

/** The sorting page itself, always dark: a row above, what is on it, the buttons. */
export function SortFrame({
  title,
  way,
  onShrink,
  middle,
  end,
  bar,
  children,
}: {
  title: string
  /** The way back. null: nobody knows yet. */
  way: WayOut | null
  /** The picture is enlarged: Escape makes it whole first. */
  onShrink?: () => void
  middle?: ReactNode
  end?: ReactNode
  bar?: ReactNode
  children: ReactNode
}) {
  useEscape(() => (onShrink ? onShrink() : way?.leave()))
  return (
    <main
      data-slot="sort-page"
      className={cn(
        "dark fixed inset-0 flex flex-col bg-background text-foreground",
        // On a phone on its side the buttons are a column at the right.
        bar &&
          "lying:grid lying:grid-cols-[minmax(0,1fr)_calc(152px+env(safe-area-inset-right))] lying:grid-rows-[auto_auto_minmax(0,1fr)] lying:[&>:last-child]:col-start-2 lying:[&>:last-child]:row-span-full lying:[&>:last-child]:row-start-1"
      )}
    >
      <title>{`${title} · Lossify`}</title>
      <PictureFrame
        top={
          <div className="@container/top min-w-0 flex-1">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
              {way ? (
                <BackLink
                  to={way.to}
                  onClick={way.onClick}
                  className="justify-self-start pr-1"
                >
                  <span className="@max-[20rem]/top:sr-only">{way.name}</span>
                </BackLink>
              ) : (
                <span />
              )}
              <p className="text-sm font-semibold">{middle}</p>
              <div className="justify-self-end">{end}</div>
            </div>
          </div>
        }
        bottom={bar}
      >
        {children}
      </PictureFrame>
    </main>
  )
}
