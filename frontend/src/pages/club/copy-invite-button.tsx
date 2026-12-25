import { Copy } from "lucide-react"

import {
  useLazyGetWorkspaceQuery,
  useResetInviteLinkMutation,
} from "@/app/api/endpoints/workspace"
import { PendingButton } from "@/components/shared/pending-button"
import type { InviteDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { chatLinks } from "@/lib/chat-links"
import { copyWhenReady } from "@/lib/clipboard"
import { workingLink } from "@/lib/invites"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** The invite link in one tap. When there is none that works, a club admin gets a new one with the same tap. */
export function CopyInviteButton({
  wid,
  invite,
  label,
}: {
  wid: string
  /** Left out where the page doesn't know it. */
  invite?: InviteDto | null
  label: string
}) {
  const t = useTexts("club")
  const format = useFormat()
  const [loadClub, { isFetching }] = useLazyGetWorkspaceQuery()
  const [createLink, { isLoading: creating }] = useResetInviteLinkMutation()

  const linkThatWorks = async () => {
    const now = invite ?? (await loadClub(wid).unwrap()).invite
    return workingLink(now) ?? createLink(wid).unwrap()
  }

  const copy = async () => {
    const link = linkThatWorks()
    try {
      const copied = await copyWhenReady(
        link.then(({ code }) => chatLinks.join(code))
      )
      const until = format.dayOf((await link).expiresAt)
      if (copied)
        notify.success(
          t.shared.copiedToSend,
          t.club.inviteLink.works({ until })
        )
      else notify.error(t.club.inviteLink.notCopied)
    } catch (error) {
      notify.failed(error, t.club.inviteLink.notReady, {
        retry: () => void copy(),
      })
    }
  }

  return (
    <PendingButton
      pending={isFetching || creating}
      pendingLabel={label}
      variant="ink"
      onClick={() => void copy()}
    >
      <Copy data-icon="inline-start" aria-hidden="true" />
      {label}
    </PendingButton>
  )
}
