import { useRef } from "react"
import { Link } from "react-router-dom"

import { useGetMeQuery } from "@/app/api/endpoints/auth"
import { useSignOut } from "@/app/session/use-sign-out"
import { PendingButton } from "@/components/shared/pending-button"
import { Button } from "@/components/ui/button"
import type { InvitationDto, WaitingRequestDto } from "@/contracts/api"
import { InvitationAnswer } from "@/features/invitations/invitation-answer"
import { InvitationRows } from "@/features/invitations/invitation-rows"
import { WaitingRequests } from "@/features/invitations/waiting-requests"
import { WithdrawButton } from "@/features/invitations/withdraw-button"
import { InviteLinkForm } from "@/pages/public/invite-link-form"
import { PublicPage } from "@/pages/public/public-page"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import type { StartState } from "@/pages/start/start-page"
import { useTexts, type Texts } from "@/texts"

const SECONDS_FRESH = 10

/** What the page is about: a club that invited them by email, one that they have asked, or else that there is none yet. */
function heading(
  { invitations: t }: Texts,
  invitations: InvitationDto[],
  asked: WaitingRequestDto[]
) {
  if (invitations.length === 0) {
    if (asked.length === 0) return { tab: t.noClub.tab, title: t.noClub.title }
    if (asked.length === 1)
      return {
        tab: t.ask.tab,
        intro: t.ask.waiting,
        title: asked[0].workspaceName,
      }
    return { tab: t.ask.tab, title: t.noClub.waitingFor(asked.length) }
  }
  const { tab } = t
  if (invitations.length > 1)
    return { tab, title: t.noClub.several(invitations.length) }
  const [{ workspaceName, invitedByName }] = invitations
  return {
    tab,
    intro: t.invitedBy(invitedByName),
    title: workspaceName,
  }
}

/**
 * Signed in, but in no club: first the invitations by email and the clubs that have yet to answer, then two ways on, into
 * a club that is here or a new one.
 */
export default function NoClubPage() {
  const texts = useTexts()
  const t = texts.invitations.noClub
  // Somebody may have added them, also while they asked for it in another app, or their club may just be gone.
  const me = useGetMeQuery(undefined, {
    refetchOnMountOrArgChange: SECONDS_FRESH,
    refetchOnFocus: true,
  })
  const { signOut, isSigningOut } = useSignOut()
  const title = useRef<HTMLHeadingElement>(null)
  const invitations = me.data?.invitations ?? []
  const asked = me.data?.joinRequests ?? []
  const invited = invitations.length > 0
  useFocusAfterRemoval(invitations.length + asked.length, title)

  return (
    <PublicPage {...heading(texts, invitations, asked)} titleRef={title}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
        {invited && (
          <div className="grid gap-4 border-b pb-8">
            {invitations.length === 1 ? (
              <InvitationAnswer
                invitation={invitations[0]}
                size="lg"
                className="*:flex-1"
              />
            ) : (
              <InvitationRows invitations={invitations} />
            )}
            <p className="text-sm text-pretty text-muted-foreground">
              {t.whoSees(invitations.length)}
            </p>
          </div>
        )}
        {asked.length > 0 && (
          <div className="grid gap-4 border-b pb-8">
            {invited && (
              <h2 className="font-semibold">{texts.invitations.ask.waiting}</h2>
            )}
            <p className="text-pretty text-muted-foreground">{t.waitingWhy}</p>
            {asked.length === 1 && !invited ? (
              <WithdrawButton request={asked[0]} />
            ) : (
              <WaitingRequests requests={asked} />
            )}
          </div>
        )}
        <section>
          <h2 className="font-semibold">
            {invited ? t.withLinkToo : t.withLink}
          </h2>
          <p className="mt-1 mb-4 text-pretty text-muted-foreground">
            {t.withLinkWhy}
          </p>
          <InviteLinkForm />
        </section>
        {me.data?.canStartClub && (
          <section>
            <h2 className="font-semibold">{t.newClub}</h2>
            <p className="mt-1 mb-4 text-pretty text-muted-foreground">
              {t.newClubWhy}
            </p>
            <Button
              size="lg"
              variant={invited || asked.length > 0 ? "outline" : "default"}
              nativeButton={false}
              render={
                <Link
                  to="/start"
                  state={{ ownClub: true } satisfies StartState}
                />
              }
            >
              {texts.start.title}
            </Button>
          </section>
        )}
        <div className="grid justify-items-start gap-2 border-t pt-6">
          {me.data && (
            <p className="text-sm text-pretty wrap-anywhere text-muted-foreground">
              {t.account({ email: me.data.user.email, invited })}
            </p>
          )}
          <PendingButton
            variant="outline"
            className="h-auto min-h-10 max-w-full py-2 whitespace-normal"
            pending={isSigningOut}
            pendingLabel={t.signingOut}
            onClick={() => void signOut()}
          >
            {t.otherAccount}
          </PendingButton>
        </div>
      </div>
    </PublicPage>
  )
}
