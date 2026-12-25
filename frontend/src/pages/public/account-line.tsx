import { useSignOut } from "@/app/session/use-sign-out"
import { PendingButton } from "@/components/shared/pending-button"
import { useTexts } from "@/texts"

/** Whom the page speaks to, and the way to somebody else without losing the link. */
export function AccountLine({
  email,
  stayOn,
}: {
  email: string
  stayOn: string
}) {
  const { invitations: t } = useTexts()
  const { signOut, isSigningOut } = useSignOut(stayOn)
  return (
    <div className="grid justify-items-start gap-1 text-sm">
      <p className="wrap-anywhere text-muted-foreground">
        {t.signedInAs(email)}
      </p>
      <PendingButton
        variant="link"
        className="-mx-1 min-h-11 px-1 text-foreground underline"
        pending={isSigningOut}
        pendingLabel={t.noClub.signingOut}
        onClick={() => void signOut()}
      >
        {t.noClub.otherAccount}
      </PendingButton>
    </div>
  )
}
