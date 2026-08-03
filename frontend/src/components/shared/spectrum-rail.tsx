import { cn } from "@/lib/utils"

/**
 * A segmented level meter used as Lossify's accent motif. It appears on space
 * cards, the active space tab, and the active sidebar item, so one shape marks
 * "this is the live thing" everywhere in the shell.
 *
 * The rail is decorative: state is always also stated in text nearby.
 */
export function SpectrumRail({
  color,
  bars = 24,
  className,
}: {
  /** Any CSS color. Defaults to the mint brand accent. */
  color?: string
  bars?: number
  className?: string
}) {
  return (
    <div
      aria-hidden="true"
      data-slot="spectrum-rail"
      className={cn("spectrum-rail", className)}
      style={
        color ? ({ "--rail-color": color } as React.CSSProperties) : undefined
      }
    >
      {Array.from({ length: bars }, (_, index) => (
        <i
          key={index}
          // Drives both the mount settle and the hover sweep, so the rail
          // animates along its length instead of all at once.
          style={{ "--bar-index": index % 12 } as React.CSSProperties}
        />
      ))}
    </div>
  )
}
