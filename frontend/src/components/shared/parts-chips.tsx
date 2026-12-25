import { Check } from "lucide-react"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { partIcon } from "@/lib/part-style"

/** The club's parts to choose from. Whoever shows them decides when the choice is saved. */
export function PartsChips({
  parts,
  value,
  label,
  onChange,
}: {
  parts: string[]
  value: string[]
  label: string
  onChange: (chosen: string[]) => void
}) {
  return (
    <ToggleGroup
      multiple
      value={value}
      onValueChange={onChange}
      aria-label={label}
      className="w-full flex-wrap"
    >
      {parts.map((part) => {
        const Icon = partIcon(part)
        return (
          <ToggleGroupItem
            key={part}
            value={part}
            className="group h-auto min-h-11 max-w-full gap-2 border-foreground/25 px-4 py-2 text-left font-semibold whitespace-normal hover:border-foreground/50 aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary"
          >
            <Icon className="group-aria-pressed:hidden" aria-hidden="true" />
            <Check
              className="hidden group-aria-pressed:block"
              strokeWidth={3}
              aria-hidden="true"
            />
            {part}
          </ToggleGroupItem>
        )
      })}
    </ToggleGroup>
  )
}
