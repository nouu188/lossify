import { useState } from "react"

import { useTakeBackInvitationsMutation } from "@/app/api/endpoints/workspace"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Button } from "@/components/ui/button"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** For everybody picked who has not joined yet, however many somebody has invited. */
export function TakeBackInvitations({
  wid,
  memberIds,
  onDone,
  finalFocus,
}: {
  wid: string
  memberIds: string[]
  onDone: () => void
  finalFocus: () => HTMLElement | null
}) {
  const { takeBack: t } = useTexts("club").people
  const [takeBack, { isLoading }] = useTakeBackInvitationsMutation()
  const [asking, setAsking] = useState(false)
  const n = memberIds.length

  const save = async () => {
    try {
      const { takenBackIds } = await takeBack({ wid, memberIds }).unwrap()
      notify.success(t.done(takenBackIds.length))
      onDone()
    } catch (error) {
      notify.failed(error, t.failed)
    }
    setAsking(false)
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setAsking(true)}>
        {t.button(n)}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t.question(n)}
        description={t.text(n)}
        confirmLabel={t.button(n)}
        cancelLabel={t.keep(n)}
        destructive
        pending={isLoading}
        finalFocus={finalFocus}
        onConfirm={() => void save()}
      />
    </>
  )
}
