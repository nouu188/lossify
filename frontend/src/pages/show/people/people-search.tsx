import { useRef } from "react"

import { useAppDispatch } from "@/app/hooks"
import { SearchField } from "@/components/shared/search-field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { normalizeText } from "@/contracts/logic"
import {
  peopleOrderChanged,
  type PeopleOrder,
} from "@/features/ui-preferences/ui-preferences-slice"
import type { useViewText } from "@/hooks/use-view-params"
import { useTexts } from "@/texts"

/**
 * Finds somebody by name or part, and says who comes first. For shows where not everybody fits on one screen. The parts
 * to tap are always there on a laptop, and on a phone while somebody is in the field.
 */
export function PeopleSearch({
  search,
  order,
  parts,
}: {
  search: ReturnType<typeof useViewText>
  order: PeopleOrder
  /** What people here can play, and how many can. */
  parts: { name: string; count: number }[]
}) {
  const t = useTexts("show")
  const words = t.people.search
  const orders: Record<PeopleOrder, string> = {
    name: words.byName,
    songs: words.bySongs,
  }
  const dispatch = useAppDispatch()
  const field = useRef<HTMLInputElement>(null)
  const typed = normalizeText(search.text)
  const picked = parts.find(({ name }) => normalizeText(name) === typed)
  return (
    <div className="group/search space-y-2">
      <div className="flex flex-wrap gap-2 md:max-w-lg">
        <SearchField
          ref={field}
          label={words.label}
          placeholder={words.placeholder}
          value={search.text}
          onChange={(event) => search.setText(event.target.value)}
          onBlur={search.save}
        />
        <Select
          items={orders}
          value={order}
          onValueChange={(next) => next && dispatch(peopleOrderChanged(next))}
        >
          <SelectTrigger
            aria-label={words.order({ chosen: orders[order] })}
            className="w-auto shrink-0"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(orders) as PeopleOrder[]).map((key) => (
              <SelectItem key={key} value={key}>
                {orders[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div
        // A tap leaves the focus in the field, or these would be gone before it counts.
        onMouseDown={(event) => event.preventDefault()}
        className="flex items-baseline gap-x-3 gap-y-1.5 max-md:hidden max-md:flex-wrap max-md:group-has-[input:focus]/search:flex max-md:focus-within:flex"
      >
        <span id="can-play" className="shrink-0 text-sm text-muted-foreground">
          {words.canPlay}
        </span>
        <ToggleGroup
          aria-labelledby="can-play"
          variant="outline"
          size="sm"
          value={picked ? [picked.name] : []}
          onValueChange={([part]) => {
            search.setText(part ?? "")
            // On a phone the keyboard goes, and with it these parts: now it is about the people.
            field.current?.blur()
          }}
          className="flex-wrap"
        >
          {parts.map(({ name, count }) => (
            <ToggleGroupItem
              key={name}
              value={name}
              aria-label={`${name}, ${t.units.people(count)}`}
              className="gap-1.5"
            >
              {name}
              <span className="text-muted-foreground">{count}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  )
}
