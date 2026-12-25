import {
  usePutBackFreeTimeMutation,
  useRestoreFreeTimeMutation,
} from "@/app/api/endpoints/availability"
import { useSession } from "@/app/session/use-session"
import type { PersonRefDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/**
 * "Put it back": the free time of the reader, or of a `person`, is as they had it themselves. The server does it, because
 * only there is still known afterwards who had changed what: Undo brings all of it back with the same names.
 */
export function usePutBack(
  person: PersonRefDto | undefined,
  /** Also when the board is gone by then. */
  onUndone: () => void
) {
  const { freeTime: t } = useTexts()
  const { workspaceId, memberId } = useSession()
  const [send, { isLoading }] = usePutBackFreeTimeMutation()
  const [restore] = useRestoreFreeTimeMutation()
  const name = person?.name ?? null
  const whose = {
    wid: workspaceId ?? "",
    memberId: person?.memberId ?? memberId ?? "",
  }

  const putBack = async () => {
    try {
      const { undoId } = await send(whose).unwrap()
      notify.undo(t.fill.putBackDone({ name }), () => void undo(undoId))
    } catch (error) {
      notify.failed(error, t.notSaved({ name }), {
        retry: () => void putBack(),
      })
    }
  }
  const undo = async (undoId: string) => {
    try {
      await restore({ ...whose, undoId }).unwrap()
      onUndone()
    } catch (error) {
      notify.failed(error, t.notSaved({ name }), {
        retry: () => void undo(undoId),
      })
    }
  }
  return { putBack, isPuttingBack: isLoading }
}
