import type { ComponentProps } from "react"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Meter } from "@/contracts/api"
import { METERS } from "@/contracts/constants"
import { cn } from "@/lib/utils"

const NOT_SET = "none"

/** 4/4, 3/4 and so on. `empty` stands there in grey when nobody said, `clearable` lets people choose that. */
export function MeterSelect({
  value,
  onChange,
  empty,
  clearable = false,
  className,
  ...trigger
}: Omit<ComponentProps<typeof SelectTrigger>, "value" | "onChange"> & {
  value: Meter | null
  onChange: (meter: Meter | null) => void
  empty: string
  clearable?: boolean
}) {
  return (
    <Select
      items={{
        [NOT_SET]: empty,
        ...Object.fromEntries(METERS.map((meter) => [meter, meter])),
      }}
      value={value ?? NOT_SET}
      onValueChange={(chosen) =>
        onChange(METERS.find((meter) => meter === chosen) ?? null)
      }
    >
      <SelectTrigger
        {...trigger}
        className={cn(value === null && "text-muted-foreground", className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {METERS.map((meter) => (
          <SelectItem key={meter} value={meter}>
            {meter}
          </SelectItem>
        ))}
        {clearable && <SelectItem value={NOT_SET}>{empty}</SelectItem>}
      </SelectContent>
    </Select>
  )
}
