import { useMemo } from "react"

import { useSession } from "@/app/session/use-session"
import { createFormatter, type Formatter } from "@/lib/format"
import { useTexts } from "@/texts"

/**
 * Date formatting in the club's timezone and the reader's language. Every date in the UI goes through this hook. Pass a
 * zone to override, e.g. in tests.
 */
export function useFormat(timeZone?: string): Formatter {
  const session = useSession()
  const { dates } = useTexts()
  const zone = timeZone ?? session.timezone
  return useMemo(() => createFormatter(dates, zone), [dates, zone])
}
