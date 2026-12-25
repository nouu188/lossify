import { useState, type ReactNode } from "react"
import { Link, Navigate, useLocation } from "react-router-dom"

import { useGetAuthConfigQuery, useGetMeQuery } from "@/app/api/endpoints/auth"
import { useStartClubMutation } from "@/app/api/endpoints/club"
import { useAppSelector } from "@/app/hooks"
import { SessionEnded } from "@/app/session/require-auth"
import { useSamePerson } from "@/app/session/use-same-person"
import { useSession } from "@/app/session/use-session"
import { Button } from "@/components/ui/button"
import { StartingNote } from "@/components/states/starting-note"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedPending } from "@/hooks/use-delayed-pending"
import { isApiError, notTheirConnection } from "@/lib/problem"
import { PublicPage } from "@/pages/public/public-page"
import { StartForm } from "@/pages/start/start-form"
import { useTexts } from "@/texts"

/** Of the link on "no club": they saw their invitations and want a club of their own. */
export interface StartState {
  ownClub: true
}

/** Anybody can open this address. Whoever is not signed in goes through the login page, which says what it is for. */
export default function StartPage() {
  const texts = useTexts()
  const t = texts.start
  const me = useGetMeQuery()
  const config = useGetAuthConfigQuery()
  const { membership } = useSession()
  // Up here: once the club exists the session knows it, and this page would say "you're already in it".
  const [startClub, started] = useStartClubMutation()
  const ended = useAppSelector((state) => state.appState.session === "ended")
  const loading = me.isLoading || config.isLoading
  const slow = useDelayedPending(loading)
  useSamePerson(me.data?.user.id)

  if (ended) return <SessionEnded />
  if (loading)
    return slow ? (
      <div className="grid w-full max-w-sm gap-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-11 w-full rounded-lg" />
        <Skeleton className="h-12 w-full rounded-full" />
        <StartingNote />
      </div>
    ) : null

  const signedOut =
    me.data === null || (isApiError(me.error) && me.error.status === 401)
  if (signedOut && config.data?.clubSignUp)
    return <Navigate to="/login?returnTo=%2Fstart" replace />
  if (signedOut && config.data) return <Closed />

  const person = me.data
  if (!person)
    return (
      <PublicPage
        tab={t.title}
        title={texts.shared.state.unavailable}
        lead={notTheirConnection(me.error ?? config.error) ?? t.notReached}
      >
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => {
            if (me.isError) void me.refetch()
            if (config.isError) void config.refetch()
          }}
        >
          {texts.common.retry}
        </Button>
      </PublicPage>
    )

  if (membership && !started.data)
    return (
      <PublicPage
        tab={t.title}
        intro={texts.invitations.alreadyIn}
        title={membership.workspaceName}
      >
        <Button
          size="lg"
          nativeButton={false}
          render={<Link to="/app" replace />}
        >
          {t.openClub}
        </Button>
        <p className="text-sm text-pretty text-muted-foreground">
          {t.leaveFirst({
            clubs: person.memberships.length,
            link: (words) => (
              <Link
                to="/app/me#account"
                className="font-medium text-foreground underline underline-offset-4"
              >
                {words}
              </Link>
            ),
          })}
        </p>
      </PublicPage>
    )

  return (
    <InvitationFirst invited={person.invitations.length > 0}>
      {person.canStartClub || started.data ? (
        <PublicPage tab={t.title} title={t.title} lead={t.lead}>
          <StartForm
            email={person.user.email}
            startClub={(input) => startClub(input).unwrap()}
            started={started.data !== undefined}
          />
        </PublicPage>
      ) : (
        <Closed email={person.user.email} />
      )}
    </InvitationFirst>
  )
}

/**
 * Whoever is invited may be about to start their club a second time. "No club" shows the invitation, with a way back
 * here. Decided once: an invitation that arrives later must not take the form from somebody who is typing.
 */
function InvitationFirst({
  invited,
  children,
}: {
  invited: boolean
  children: ReactNode
}) {
  const { state } = useLocation() as { state: StartState | null }
  const [showInvitation] = useState(invited && !state?.ownClub)
  return showInvitation ? <Navigate to="/no-club" replace /> : children
}

function Closed({ email }: { email?: string }) {
  const { start: t, invitations } = useTexts()
  return (
    <PublicPage tab={t.title} title={t.closed.title} lead={t.closed.lead}>
      <div className="grid justify-items-start gap-2">
        <Button
          variant="outline"
          nativeButton={false}
          render={<Link to={email ? "/no-club" : "/login"} replace />}
        >
          {email ? t.closed.haveLink : t.closed.toSignIn}
        </Button>
        {email && (
          <p className="text-sm wrap-anywhere text-muted-foreground">
            {invitations.signedInAs(email)}
          </p>
        )}
      </div>
    </PublicPage>
  )
}
