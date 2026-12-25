import type { InvitationDto } from "@/contracts/api"
import { InvitationRows } from "@/features/invitations/invitation-rows"
import { useTexts } from "@/texts"

/** For somebody who is in a club already, so it only shows when there is something to answer. */
export function MyInvitations({
  invitations,
}: {
  invitations: InvitationDto[]
}) {
  const t = useTexts().invitations
  if (invitations.length === 0) return null
  return (
    <section
      aria-labelledby="invitations-title"
      className="rounded-xl bg-muted p-4"
    >
      <h2 id="invitations-title" className="font-semibold">
        {t.others(invitations.length)}
      </h2>
      <p className="mt-1 mb-4 text-sm text-pretty text-muted-foreground">
        {t.othersWhy}
      </p>
      <InvitationRows
        invitations={invitations}
        joinedHint={t.answer.switchHint}
      />
    </section>
  )
}
