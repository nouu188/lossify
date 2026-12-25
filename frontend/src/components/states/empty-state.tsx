import type { ReactNode } from "react"

import type { Cover } from "@/contracts/api"
import { CoverThumb } from "@/components/shared/cover-thumb"
import { cn } from "@/lib/utils"

export type EmptyStateKind = "first-run" | "no-results" | "waiting"

const COVERS: Record<EmptyStateKind, Cover> = {
  "first-run": { ink: "lacquer", motif: "record" },
  "no-results": { ink: "slate", motif: "lamp" },
  waiting: { ink: "jade", motif: "moon" },
}

/** What is missing, what to do about it, one button. */
export function EmptyState({
  kind,
  title,
  description,
  action,
  className,
}: {
  kind: EmptyStateKind
  title: ReactNode
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 px-6 py-12 text-center",
        className
      )}
    >
      <CoverThumb cover={COVERS[kind]} size="lg" className="mb-3 size-24" />
      <p className="text-lg font-semibold text-balance">{title}</p>
      {description && (
        <p className="max-w-sm text-balance text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}
