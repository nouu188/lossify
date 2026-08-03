import { ChevronLeft, ChevronRight } from "lucide-react"
import type { ReactNode } from "react"

import { SpectrumRail } from "@/components/shared/spectrum-rail"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

export function ActivityMetric({
  label,
  value,
  accent = "var(--spectrum-1)",
}: {
  label: string
  value: number
  /** Spectrum stop for the rail. Defaults to the indigo signal stop. */
  accent?: string
}) {
  return (
    <Card size="sm" className="overflow-hidden">
      <SpectrumRail color={accent} bars={16} />
      <CardContent>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  )
}

export function ActivityField({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
    </label>
  )
}

export function PaginationControls({
  page,
  pageCount,
  onPageChange,
}: {
  page: number
  pageCount: number
  onPageChange: (page: number) => void
}) {
  if (pageCount <= 1) return null

  return (
    <nav
      className="mt-auto flex items-center justify-between gap-2 pt-4"
      aria-label="Rehearsal list pagination"
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page === 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft data-icon="inline-start" />
        Previous
      </Button>
      <p className="text-xs text-muted-foreground">
        Page {page} of {pageCount}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page === pageCount}
        onClick={() => onPageChange(page + 1)}
      >
        Next
        <ChevronRight data-icon="inline-end" />
      </Button>
    </nav>
  )
}
