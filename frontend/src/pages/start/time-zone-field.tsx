import { ChevronDown } from "lucide-react"
import { lazy, Suspense, useState } from "react"

import { describeZone } from "@/lib/time-zones"
import { useTexts } from "@/texts"

// Most people keep the zone their device names, so the list loads only for the others.
const TimeZoneDialog = lazy(() => import("@/pages/start/time-zone-dialog"))

/** Looks like a select, opens a list with a search. */
export function TimeZoneField({
  value,
  onChange,
}: {
  value: string
  onChange: (zone: string) => void
}) {
  const [choosing, setChoosing] = useState(false)
  const t = useTexts()
  const { city, detail } = describeZone(t, value)

  return (
    <div className="grid gap-2">
      <span id="time-zone-label" className="text-sm leading-none font-medium">
        {t.common.timeZone}
      </span>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-labelledby="time-zone-label time-zone-value"
        aria-describedby="time-zone-hint"
        onClick={() => setChoosing(true)}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-input bg-background px-3 py-1.5 text-left transition-colors outline-none hover:border-foreground/50 focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground"
      >
        <span id="time-zone-value" className="min-w-0 flex-1">
          <span className="block">{city}</span>
          <span className="block text-sm text-muted-foreground">{detail}</span>
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </button>
      <p
        id="time-zone-hint"
        className="text-sm text-pretty text-muted-foreground"
      >
        {t.start.zoneHint}
      </p>
      {choosing && (
        <Suspense>
          <TimeZoneDialog
            value={value}
            onClose={() => setChoosing(false)}
            onChoose={(zone) => {
              onChange(zone)
              setChoosing(false)
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
