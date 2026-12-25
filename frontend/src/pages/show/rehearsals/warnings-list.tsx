import { TriangleAlert } from "lucide-react"

import { cn } from "@/lib/utils"

/** Things to check. They inform and never block. */
export function WarningsList({
  items,
  className,
}: {
  items: string[]
  className?: string
}) {
  if (items.length === 0) return null
  return (
    <ul
      className={cn(
        "grid gap-1.5 text-sm font-medium text-warning-text",
        className
      )}
    >
      {items.map((text, index) => (
        // Two warnings can read the same (one per overlapping rehearsal), so the index is part of the key.
        <li
          key={`${index}-${text}`}
          className="flex gap-2 text-pretty wrap-anywhere"
        >
          <TriangleAlert
            className="mt-[calc((1lh-1rem)/2)] size-4 shrink-0"
            aria-hidden="true"
          />
          {text}
        </li>
      ))}
    </ul>
  )
}
