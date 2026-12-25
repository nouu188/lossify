import type { ReactNode } from "react"

import { RegionError } from "@/components/states/region-error"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedPending } from "@/hooks/use-delayed-pending"

/**
 * Wraps an async region. Nothing for 400 ms, then a skeleton on
 * first load; RegionError when the load failed and there is nothing cached;
 * cached content stays put while refetching.
 */
export function QueryState({
  isLoading,
  isError,
  hasData,
  what,
  onRetry,
  skeleton,
  children,
}: {
  isLoading: boolean
  isError: boolean
  hasData: boolean
  /** Names the region in the error copy, e.g. "the lineup". */
  what: string
  onRetry?: () => void
  skeleton?: ReactNode
  children: ReactNode
}) {
  const showSkeleton = useDelayedPending(isLoading && !hasData, 400, 200)
  if (isError && !hasData) return <RegionError what={what} onRetry={onRetry} />
  if (!hasData)
    return showSkeleton
      ? (skeleton ?? <Skeleton className="h-24 w-full" />)
      : null
  return <>{children}</>
}
