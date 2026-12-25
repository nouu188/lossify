import { Check, X } from "lucide-react"

import type { GearDto } from "@/contracts/api"
import { bringDay, todayYmd } from "@/contracts/logic"
import type { Formatter } from "@/lib/format"
import type { CopiedGearTime } from "@/texts/en/core/copied"

type Show = { eventAt: string }

export const GEAR_ANSWER_ICONS = { yes: Check, no: X }

/** "Dây jack (4 sợi)" */
export const withNoteBehind = ({
  name,
  note,
}: {
  name: string
  note: string
}): string => (note ? `${name} (${note})` : name)

/** From the start of the day everything has to be there. Whether the show is over is another question. */
export const isBringDay = (
  { bringBy }: Pick<GearDto, "bringBy">,
  { eventAt }: Show,
  timeZone: string,
  now: number
): boolean =>
  todayYmd(timeZone, now) >= bringDay({ bringBy, eventAt }, timeZone)

/** When everything has to be there, for a sentence. The day only where it is not the day of the show. */
export const gearTime = (
  format: Formatter,
  bringBy: string | null,
  { eventAt }: Show
): CopiedGearTime | null =>
  bringBy
    ? {
        time: format.time(bringBy),
        day:
          format.daysUntil(bringBy) === format.daysUntil(eventAt)
            ? null
            : format.dayOf(bringBy),
      }
    : null
