import type { ComponentProps } from "react"

import { Button } from "@/components/ui/button"
import type { PersonRefDto } from "@/contracts/api"
import { useFillFreeTime } from "@/pages/availability/use-fill-free-time"
import { useTexts } from "@/texts"

/** Beside a reminder about free time: for whoever sent their times in the chat and cannot fill them in themselves. */
export function FillFreeTimeButton({
  people,
  kind = "start",
  week,
  fallbackFocus,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick" | "children"> & {
  /** Without the reader. Nobody: no button. */
  people: PersonRefDto[]
  kind?: "start" | "change" | "full"
  /** Monday of the week that they are asked for, "2027-01-04". */
  week?: string
  fallbackFocus?: () => HTMLElement | null
}) {
  const t = useTexts()
  const fill = useFillFreeTime()
  if (people.length === 0) return null
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      {...props}
      onClick={() => fill(people, fallbackFocus, week)}
    >
      {t.freeTime.fill[kind]}
    </Button>
  )
}
