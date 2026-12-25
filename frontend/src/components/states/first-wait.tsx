import { RouteFallback } from "@/app/route-fallback"
import { StartingNote } from "@/components/states/starting-note"

/** The whole screen while nobody knows yet who is looking: nothing, then the mark, then why it takes longer. */
export function FirstWait() {
  return (
    <div className="relative">
      <RouteFallback />
      {/* Under the mark, which does not move when it comes. */}
      <StartingNote className="absolute inset-x-6 top-[calc(50%+2.5rem)] mx-auto max-w-sm text-center text-balance" />
    </div>
  )
}
