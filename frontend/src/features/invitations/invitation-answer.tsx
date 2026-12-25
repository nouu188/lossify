import { useState } from "react"
import { useNavigate } from "react-router-dom"

import {
  useAcceptInvitationMutation,
  useDeclineInvitationMutation,
} from "@/app/api/endpoints/join"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import type { InvitationDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { cn } from "@/lib/utils"
import { textsNow, useTexts } from "@/texts"

/** Yes or no to a club that added this person's address. After a yes the app opens in that club. */
export function InvitationAnswer({
  invitation: { id, workspaceName: club },
  size,
  joinedHint,
  className,
}: {
  invitation: InvitationDto
  size?: "lg"
  /** What somebody has to know who was in a club already. */
  joinedHint?: string
  className?: string
}) {
  const { answer: t, joining } = useTexts().invitations
  const navigate = useNavigate()
  const [accept, accepting] = useAcceptInvitationMutation()
  const [decline, declining] = useDeclineInvitationMutation()
  const [askingNo, setAskingNo] = useState(false)

  const join = async () => {
    try {
      await accept(id).unwrap()
      notify.success(textsNow().invitations.answer.joined({ club }), joinedHint)
      navigate("/app", { replace: true })
    } catch (error) {
      notify.failed(error, textsNow().invitations.joinFailed)
    }
  }
  const sayNo = async () => {
    try {
      await decline(id).unwrap()
      notify.success(textsNow().invitations.answer.declined({ club }))
    } catch (error) {
      notify.failed(error, textsNow().invitations.answer.declineFailed)
    }
    setAskingNo(false)
  }

  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      <PendingButton
        size={size}
        className="pointer-coarse:min-h-11"
        aria-label={t.joinClub({ club })}
        pending={accepting.isLoading}
        pendingLabel={joining}
        onClick={() => void join()}
      >
        {t.join}
      </PendingButton>
      <Button
        size={size}
        variant="outline"
        className="pointer-coarse:min-h-11"
        aria-label={t.declineClub({ club })}
        disabled={accepting.isLoading}
        onClick={() => setAskingNo(true)}
      >
        {t.decline}
      </Button>
      <ConfirmDialog
        open={askingNo}
        onOpenChange={setAskingNo}
        title={t.declineTitle({ club })}
        description={t.declineWhy}
        confirmLabel={t.declineConfirm}
        cancelLabel={t.keep}
        pending={declining.isLoading}
        onConfirm={() => void sayNo()}
      />
    </div>
  )
}
