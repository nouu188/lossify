import type { ReactNode } from "react"

import { RegionError } from "@/components/states/region-error"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedPending } from "@/hooks/use-delayed-pending"

/**
 * Wraps an async region. Nothing for 400 ms, then a skeleton on first load, for 300 ms at least; RegionError when the
 * load failed and there is nothing cached; cached content stays put while refetching.
 */
export function QueryState({
  isLoading,
  isError,
  hasData,
  what,
  onRetry,
  skeleton,
  hasWaited = false,
  children,
}: {
  isLoading: boolean
  isError: boolean
  hasData: boolean
  /** Names the region in the error copy, e.g. "the lineup". */
  what: string
  onRetry?: () => void
  skeleton?: ReactNode
  /** Somebody waited for this already, before the page opened: the skeleton is due at once. */
  hasWaited?: boolean
  children: ReactNode
}) {
  const showSkeleton = useDelayedPending(
    isLoading && !hasData,
    hasWaited ? 0 : undefined
  )
  if (isError && !hasData) return <RegionError what={what} onRetry={onRetry} />
  if (showSkeleton)
    return <>{skeleton ?? <Skeleton className="h-24 w-full" />}</>
  return hasData ? <>{children}</> : null
}
