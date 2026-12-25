import { Combobox } from "@base-ui/react/combobox"
import { Check, Search } from "lucide-react"
import { useMemo, useState } from "react"

import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import {
  allTimeZones,
  searchTimeZones,
  type TimeZoneOption,
} from "@/lib/time-zones"
import { useTexts } from "@/texts"

/** Enough to look through. More would only make a slow phone wait. */
const MOST_SHOWN = 50

/**
 * Type a city or a country, take one. Before that it shows the places with the same time: a device that is wrong is
 * mostly wrong about the place, and hundreds of zones are too many to scroll through on a phone.
 */
export default function TimeZoneDialog({
  value,
  onChoose,
  onClose,
}: {
  value: string
  onChoose: (zone: string) => void
  onClose: () => void
}) {
  const [search, setSearch] = useState("")
  const t = useTexts()
  const words = t.start.zones
  const zones = useMemo(() => allTimeZones(t), [t])
  const current = zones.find((option) => option.zone === value) ?? null
  const searching = search.trim() !== ""
  const shown = searching
    ? searchTimeZones(zones, search).slice(0, MOST_SHOWN)
    : zones.filter((option) => option.offset === current?.offset)

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t.common.timeZone}
      footer={
        <Button type="button" variant="outline" onClick={onClose}>
          {t.common.cancel}
        </Button>
      }
    >
      <Combobox.Root<TimeZoneOption>
        open
        inline
        items={shown}
        filter={null}
        value={current}
        onValueChange={(option) => option && onChoose(option.zone)}
        isItemEqualToValue={(a, b) => a.zone === b.zone}
        itemToStringLabel={(option) => option.city}
        inputValue={search}
        onInputValueChange={(text, { reason }) => {
          // Taking a zone must not write its name into the search.
          if (reason !== "item-press") setSearch(text)
        }}
        autoHighlight
      >
        <div className="relative pt-1">
          <Search
            className="pointer-events-none absolute start-3 top-1 h-11 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Combobox.Input
            aria-label={words.search}
            placeholder={words.search}
            autoComplete="off"
            className="h-11 w-full rounded-lg border border-input bg-background ps-9 pe-3 text-base outline-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground"
          />
        </div>
        <div className="-mx-1 mt-2 h-[45dvh] overflow-y-auto overscroll-contain">
          <Combobox.Empty className="px-3 py-6 text-muted-foreground empty:hidden">
            {words.none({ search: search.trim() })}
          </Combobox.Empty>
          {!searching && shown.length > 0 && (
            <p className="px-4 pt-1 text-sm text-muted-foreground">
              {words.sameTime}
            </p>
          )}
          <Combobox.List className="p-1 data-empty:p-0">
            {(option: TimeZoneOption) => (
              <Combobox.Item
                key={option.zone}
                value={option}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 outline-none select-none data-highlighted:bg-accent"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{option.city}</span>
                  <span className="block text-sm text-muted-foreground">
                    {option.detail}
                  </span>
                </span>
                <Combobox.ItemIndicator>
                  <Check className="size-4" aria-hidden="true" />
                </Combobox.ItemIndicator>
              </Combobox.Item>
            )}
          </Combobox.List>
        </div>
      </Combobox.Root>
    </ResponsiveDialog>
  )
}
