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
  // Two can read the same, one for each rehearsal that is in the way. Once is enough.
  const texts = [...new Set(items)]
  return (
    <ul
      className={cn(
        "grid gap-1.5 text-sm font-medium text-warning-text",
        className
      )}
    >
      {texts.map((text) => (
        <li key={text} className="flex gap-2 text-pretty wrap-anywhere">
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
