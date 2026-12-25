import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"

import type { Readiness } from "@/contracts/api"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

const LEVELS: Readiness[] = ["learning", "nearly", "ready"]

/** Three bars that fill up. Colour only repeats what the bars and the label say. */
export function ReadinessMark({
  value,
  showLabel = false,
  className,
}: {
  value: Readiness | null
  showLabel?: boolean
  className?: string
}) {
  const t = useTexts()
  const level = value ? LEVELS.indexOf(value) + 1 : 0
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="flex h-3.5 items-end gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            style={{ height: `${28 + bar * 24}%` }}
            className={cn(
              "w-1 rounded-[1px] transition-colors duration-(--duration-base)",
              bar > level
                ? "bg-foreground/20"
                : level === 3
                  ? "bg-success"
                  : "bg-foreground"
            )}
          />
        ))}
      </span>
      <span className={showLabel ? "text-sm" : "sr-only"}>
        {t.shared.readiness[value ?? "none"]}
      </span>
    </span>
  )
}

/** "How ready are you?" One tap; tapping the current answer clears it. */
export function ReadinessPicker({
  value,
  onChange,
  songTitle,
  className,
}: {
  value: Readiness | null
  onChange: (next: Readiness | null) => void
  songTitle: string
  className?: string
}) {
  const { readiness: words } = useTexts().shared
  return (
    <div className={cn("@container", className)}>
      <RadioGroup
        aria-label={words.question({ song: songTitle })}
        value={value}
        onValueChange={(next) => onChange(next as Readiness)}
        className="grid gap-1 rounded-xl bg-muted p-1 @2xs:grid-cols-3"
      >
        {LEVELS.map((level) => (
          <Radio.Root
            key={level}
            value={level}
            onClick={() => value === level && onChange(null)}
            className="flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-1 text-sm font-medium text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground pointer-coarse:min-h-11 data-checked:bg-card data-checked:text-foreground data-checked:shadow-sm dark:data-checked:bg-foreground/15"
          >
            <ReadinessMark
              value={level}
              className="max-[380px]:hidden [&>.sr-only]:hidden"
            />
            {words[level]}
          </Radio.Root>
        ))}
      </RadioGroup>
    </div>
  )
}
