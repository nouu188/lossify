import { useState } from "react"
import { Link } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { useSignOut } from "@/app/session/use-sign-out"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import type { UserDto } from "@/contracts/api"
import { cn } from "@/lib/utils"
import { LeaveClub } from "@/pages/me/leave-club"
import { useTexts } from "@/texts"

/** Who is signed in, how to log out, and the way out of the club. */
export function Account({ user }: { user: UserDto }) {
  const { me, common } = useTexts()
  const t = me.account
  const { membership } = useSession()
  const { signOut, isSigningOut } = useSignOut()
  const [askingEverywhere, setAskingEverywhere] = useState(false)

  return (
    <>
      <div className="flex items-center gap-4">
        <MemberAvatar name={user.name} avatarUrl={user.avatarUrl} size="lg" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{user.name}</p>
          <p className="truncate text-muted-foreground">{user.email}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2 max-sm:[&_button]:px-3">
        <PendingButton
          variant="outline"
          pending={isSigningOut && !askingEverywhere}
          pendingLabel={t.loggingOut}
          onClick={() => void signOut()}
        >
          {common.logOut}
        </PendingButton>
        <Button
          variant="outline"
          className="h-auto min-h-10 max-w-full py-2 whitespace-normal"
          onClick={() => setAskingEverywhere(true)}
        >
          {t.everywhere}
        </Button>
      </div>
      <p className="mt-2 max-w-prose text-sm text-pretty text-muted-foreground">
        {t.everywhereWhen}
      </p>
      {membership && (
        <LeaveClub key={membership.memberId} membership={membership} />
      )}
      <p
        className={cn(
          "max-w-prose text-sm text-pretty text-muted-foreground",
          membership ? "mt-1" : "mt-6"
        )}
      >
        {t.whatStays}{" "}
        <Link
          to="/privacy"
          className="font-medium text-foreground underline underline-offset-4"
        >
          {common.pages.privacy}
        </Link>
      </p>
      <p className="mt-2 max-w-prose text-sm text-pretty text-muted-foreground">
        {t.pictures}
      </p>
      <ConfirmDialog
        open={askingEverywhere}
        onOpenChange={setAskingEverywhere}
        title={t.everywhereTitle}
        description={t.everywhereWhy}
        confirmLabel={t.everywhere}
        cancelLabel={t.stayLoggedIn}
        pending={isSigningOut}
        onConfirm={() =>
          void signOut({ everywhere: true }).then(() =>
            setAskingEverywhere(false)
          )
        }
      />
    </>
  )
}
