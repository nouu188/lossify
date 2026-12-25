import type { ComponentProps } from "react"

/** A few values to take over into the field that belongs to them with one press. */
export function Pills({
  options,
  ...props
}: ComponentProps<"ul"> & {
  options: {
    key: string
    label: string
    isChosen: boolean
    onChoose: () => void
  }[]
}) {
  return (
    <ul className="flex flex-wrap gap-2" {...props}>
      {options.map(({ key, label, isChosen, onChoose }) => (
        <li key={key} className="max-w-full">
          <button
            type="button"
            aria-pressed={isChosen}
            onClick={onChoose}
            className="min-h-9 max-w-full rounded-full border border-foreground/25 px-3 py-1 text-left text-sm font-medium wrap-anywhere transition-colors duration-(--duration-fast) hover:bg-muted aria-pressed:border-foreground aria-pressed:bg-accent pointer-coarse:min-h-11"
          >
            {label}
          </button>
        </li>
      ))}
    </ul>
  )
}
