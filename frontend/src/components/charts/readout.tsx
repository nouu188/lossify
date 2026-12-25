import { TONE_CLASS, type Tone } from "@/components/charts/tones"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

export interface ReadoutItem {
  tone: Tone
  /** Reads after its number: "12 nearly there". */
  label: string
  value?: number
}

/**
 * The legend of a chart and its numbers in one place: everything together at rest, one mark while the reader is
 * at it. It stays where it is, so a finger never covers it and nothing on the page moves.
 */
export function Readout({
  title,
  items = [],
}: {
  title: string
  items?: ReadoutItem[]
}) {
  const { units } = useTexts()
  return (
    <div className="@container text-sm">
      <p className="min-h-5 font-semibold">{title}</p>
      {items.length > 0 && (
        <ul className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 @max-[15rem]:grid-cols-1 @xl:auto-cols-fr @xl:grid-flow-col @xl:grid-cols-none">
          {items.map((item) => (
            <li key={item.label} className="flex items-baseline gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "size-3 shrink-0 translate-y-px rounded-[2px] chart-mark",
                  TONE_CLASS[item.tone]
                )}
              />
              <span>
                {item.value !== undefined && (
                  <span className="font-semibold">
                    {units.number(item.value)}{" "}
                  </span>
                )}
                {item.label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
