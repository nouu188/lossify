import { Link, Navigate, useSearchParams } from "react-router-dom"

import { useGetAuthConfigQuery, useGetMeQuery } from "@/app/api/endpoints/auth"
import { useAppSelector } from "@/app/hooks"
import { safeReturnTo } from "@/app/session/return-to"
import { useShortWait } from "@/hooks/use-short-wait"
import { chatLinks } from "@/lib/chat-links"
import { inAppHere } from "@/lib/in-app-browser"
import { PublicPage } from "@/pages/public/public-page"
import { SignInBox } from "@/pages/public/sign-in-box"
import { useTexts } from "@/texts"

export default function LoginPage() {
  const texts = useTexts()
  const t = texts.signIn
  const [params] = useSearchParams()
  const returnTo = safeReturnTo(params.get("returnTo"))
  const config = useGetAuthConfigQuery()
  // What stands under the ways to sign in would move down when they arrive.
  const { waits } = useShortWait(config.isLoading)
  const me = useGetMeQuery()
  const sessionEnded = useAppSelector(
    (state) => state.appState.session === "ended"
  )

  if (me.data) return <Navigate to={returnTo ?? "/app"} replace />

  const underlined = (to: string) => (words: string) => (
    <Link
      to={to}
      className="font-medium text-foreground underline underline-offset-4"
    >
      {words}
    </Link>
  )
  // The page to start a club sends everybody here who is not signed in.
  const startingClub =
    returnTo === "/start" && config.data?.clubSignUp !== false

  const heading = () => {
    if (sessionEnded)
      return {
        title: t.again,
        lead: t.ended,
      }
    if (startingClub)
      return {
        title: texts.start.title,
        lead: t.startClubLead,
      }
    return {
      title: t.title,
      lead: t.lead,
    }
  }
  const { title, lead } = heading()

  if (inAppHere())
    return (
      <PublicPage tab={t.tab} title={title}>
        <SignInBox address={chatLinks.login(returnTo)} to="lossify" />
      </PublicPage>
    )

  return (
    <PublicPage tab={t.tab} title={title} lead={lead}>
      <SignInBox address={chatLinks.login(returnTo)} to="lossify" />
      {!waits && (
        <div className="grid justify-items-start gap-3 text-sm text-pretty text-muted-foreground">
          <p>
            {startingClub
              ? t.clubIsHere
              : config.data?.clubSignUp
                ? t.newHereOrStart({ link: underlined("/start") })
                : t.newHere}
          </p>
          <p>{underlined("/privacy")(texts.common.pages.privacy)}</p>
        </div>
      )}
    </PublicPage>
  )
}
