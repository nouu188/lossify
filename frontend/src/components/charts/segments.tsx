import { TONE_CLASS, type Tone } from "@/components/charts/tones"
import { cn } from "@/lib/utils"

export interface Part {
  tone: Tone
  value: number
}

/**
 * The parts of one bar, end to end, each exactly its share. The line between two of them is taken from the later one,
 * so every part ends where its number says. Goes into a flex box that is the whole bar.
 */
export function Segments({
  parts,
  upright = false,
  numbers = false,
}: {
  parts: Part[]
  /** Bottom to top instead of left to right. */
  upright?: boolean
  /** Written on each part where it fits. */
  numbers?: boolean
}) {
  const drawn = parts.filter((part) => part.value > 0)
  const whole = drawn.reduce((sum, part) => sum + part.value, 0)
  return drawn.map(({ tone, value }, i) => (
    <span
      key={tone}
      style={{ flexBasis: `${(value / whole) * 100}%` }}
      className="relative shrink-0 grow-0"
    >
      <span
        className={cn(
          "@container absolute inset-0 grid place-items-center chart-mark",
          i > 0 && (upright ? "bottom-[min(2px,30%)]" : "left-[min(2px,30%)]"),
          TONE_CLASS[tone]
        )}
      >
        {numbers && <span className="@max-[1.75rem]:hidden">{value}</span>}
      </span>
    </span>
  ))
}
