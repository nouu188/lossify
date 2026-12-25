import { LossifyLogo } from "@/components/shared/lossify-logo"
import { StartingNote } from "@/components/states/starting-note"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedPending } from "@/hooks/use-delayed-pending"

/** The whole screen while nobody knows yet who is looking: nothing, then the mark, then why it takes longer. */
export function FirstWait() {
  const isSlow = useDelayedPending(true)
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
      {isSlow && (
        <>
          <LossifyLogo className="size-10" />
          <Skeleton className="h-2 w-40" />
        </>
      )}
      {/* Under the bar, so that the mark does not move when it comes. */}
      <div className="relative w-full max-w-sm">
        <StartingNote className="absolute inset-x-0 top-0 text-center text-balance" />
      </div>
    </div>
  )
}
