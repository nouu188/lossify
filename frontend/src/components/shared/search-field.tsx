import { Search } from "lucide-react"
import type { ComponentProps } from "react"

import { Input } from "@/components/ui/input"

/** With fewer entries than this, all of them fit on one screen and a search field only gets in the way. */
export const SEARCH_FROM = 9

/**
 * Narrows down a list on the same page while somebody types. `label` is its name; the hint inside may be shorter.
 * Always wide enough to read what is typed: in a row that wraps, what stands next to it moves under it.
 */
export function SearchField({
  label,
  placeholder = label,
  ...props
}: Omit<ComponentProps<typeof Input>, "type"> & { label: string }) {
  return (
    <div className="relative min-w-[min(10rem,100%)] flex-1">
      <Search
        className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        className="ps-9"
        {...props}
      />
    </div>
  )
}
