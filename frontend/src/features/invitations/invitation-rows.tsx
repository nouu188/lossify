import type { InvitationDto } from "@/contracts/api"
import { InvitationAnswer } from "@/features/invitations/invitation-answer"
import { useTexts } from "@/texts"

/** Clubs that wait for an answer, newest first. */
export function InvitationRows({
  invitations,
  joinedHint,
}: {
  invitations: InvitationDto[]
  joinedHint?: string
}) {
  const t = useTexts().invitations
  return (
    <ul className="grid gap-5">
      {invitations.map((invitation) => (
        <li
          key={invitation.id}
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
        >
          <div className="min-w-0">
            <p className="font-semibold wrap-anywhere">
              {invitation.workspaceName}
            </p>
            {invitation.invitedByName && (
              <p className="text-sm wrap-anywhere text-muted-foreground">
                {t.invitedYou({ name: invitation.invitedByName })}
              </p>
            )}
          </div>
          <InvitationAnswer invitation={invitation} joinedHint={joinedHint} />
        </li>
      ))}
    </ul>
  )
}
