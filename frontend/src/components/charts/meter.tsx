import { cn } from "@/lib/utils"

/** A share of a limit, 0 to 1, said in words above the bar. `tight`: little is left. */
export function Meter({
  share,
  label,
  tight,
}: {
  share: number
  label: string
  tight: boolean
}) {
  const percent = Math.min(100, Math.max(0, share * 100))
  return (
    <div className="grid gap-1.5">
      <p className="text-sm text-pretty">{label}</p>
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        aria-label={label}
        className="h-2 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--chart-count)_24%,transparent)] chart-mark"
      >
        <span
          style={{ width: `${percent}%` }}
          className={cn(
            "block h-full rounded-full chart-mark",
            percent > 0 && "min-w-2",
            tight ? "bg-chart-late" : "bg-chart-count"
          )}
        />
      </div>
    </div>
  )
}
