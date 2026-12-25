import type { SpaceDto } from "@/contracts/api"
import { showPhase } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"

/**
 * A show that is over is a memory: what was played and who played it, and no requests for work anymore. It is over once
 * its day has passed, because on the evening itself people still look things up and put things right.
 */
export function useShowOver(space: Pick<SpaceDto, "eventAt"> | undefined) {
  const { timeZone } = useFormat()
  const now = useNow()
  return (
    space !== undefined &&
    showPhase(Date.parse(space.eventAt), now, timeZone) === "past"
  )
}
