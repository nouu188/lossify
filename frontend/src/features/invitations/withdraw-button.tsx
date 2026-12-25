import { useState } from "react"

import { authApi } from "@/app/api/endpoints/auth"
import { useWithdrawRequestMutation } from "@/app/api/endpoints/join-requests"
import { useAppDispatch } from "@/app/hooks"
import { PendingButton } from "@/components/shared/pending-button"
import type { WaitingRequestDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { textsNow, useTexts } from "@/texts"

/** Takes back one's own request to join a club. They can ask again at once, so nobody checks with them first. */
export function WithdrawButton({
  request: { id, workspaceId, workspaceName: club },
  inList = false,
}: {
  request: WaitingRequestDto
  /** Several clubs stand below each other: read out which one. */
  inList?: boolean
}) {
  const t = useTexts().invitations.ask
  const dispatch = useAppDispatch()
  const [withdraw] = useWithdrawRequestMutation()
  const [busy, setBusy] = useState(false)

  const onWithdraw = async () => {
    setBusy(true)
    try {
      await withdraw(id).unwrap()
      // The server does not say whether a club admin was faster. Whether they are in the club now does.
      const me = await dispatch(
        authApi.endpoints.getMe.initiate(undefined, {
          forceRefetch: true,
          subscribe: false,
        })
      )
        .unwrap()
        .catch(() => null)
      const { ask, answer } = textsNow().invitations
      const isIn = me?.memberships.some((m) => m.workspaceId === workspaceId)
      notify.success(isIn ? answer.joined({ club }) : ask.withdrawn)
    } catch (error) {
      notify.failed(error, textsNow().invitations.ask.withdrawFailed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <PendingButton
      variant="outline"
      className="justify-self-start pointer-coarse:min-h-11"
      aria-label={inList ? t.withdrawFrom({ club }) : undefined}
      pending={busy}
      pendingLabel={t.withdrawing}
      onClick={() => void onWithdraw()}
    >
      {t.withdraw}
    </PendingButton>
  )
}
