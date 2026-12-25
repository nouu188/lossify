import { Segments, type Part } from "@/components/charts/segments"
import { cn } from "@/lib/utils"

/** One whole split into its parts, each with its number where it fits. The words are in the legend or next to it. */
export function SplitBar({
  parts,
  thin = false,
  className,
}: {
  parts: Part[]
  /** Without numbers, for a row that already says them. */
  thin?: boolean
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex w-full overflow-hidden rounded-cover text-sm font-semibold",
        thin ? "h-2.5" : "h-7",
        className
      )}
    >
      <Segments parts={parts} numbers={!thin} />
    </span>
  )
}
