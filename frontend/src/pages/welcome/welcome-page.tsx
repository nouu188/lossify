import type { ReactNode } from "react"
import { useNavigate } from "react-router-dom"

import { useListSpacesQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { InkPoster } from "@/components/shared/ink-poster"
import { Button } from "@/components/ui/button"
import { coverFor } from "@/contracts/logic"
import { useNow } from "@/hooks/use-now"
import { useShortWait } from "@/hooks/use-short-wait"
import { givenName } from "@/lib/names"
import { FreeTimePanel } from "@/pages/availability/free-time-panel"
import { useFreeTimeLoading } from "@/pages/availability/use-slots"
import { MyParts } from "@/pages/me/my-parts"
import { useSaveMyParts } from "@/pages/me/use-save-my-parts"
import { markWelcomeSkipped } from "@/pages/welcome/welcome-state"
import { useTexts } from "@/texts"

/**
 * For someone who just joined, or who runs a club that is only starting. Every answer is saved as it is given, so
 * leaving halfway loses nothing.
 */
export default function WelcomePage() {
  const { welcome: t } = useTexts()
  const { me, membership, workspaceId, isClubAdmin } = useSession()
  const now = useNow()
  const { data: spaces, isLoading } = useListSpacesQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  const isFreeTimeLoading = useFreeTimeLoading()
  const { waits } = useShortWait(isLoading || isFreeTimeLoading)
  const shows = (spaces ?? []).filter(
    (show) => show.myRole && Date.parse(show.eventAt) > now
  )
  // Nobody will add them to a show: they are the one who starts things.
  const starting = isClubAdmin && !spaces?.length
  const navigate = useNavigate()

  const saveMyParts = useSaveMyParts()

  // It says other things to somebody whose club has no show yet.
  if (!me || !membership || waits) return null
  const skip = () => {
    markWelcomeSkipped(membership.memberId)
    navigate(starting ? "/app/club" : "/app", { replace: true })
  }
  const finish = () => {
    // They have seen what somebody else filled in, and left it as it is. If this fails, /app/me asks again.
    if (membership.partsBy)
      saveMyParts(membership.capabilities).catch(() => undefined)
    skip()
  }
  const cover = coverFor(me.user.name)
  const club = <span className="font-semibold">{membership.workspaceName}</span>
  return (
    <div className="mx-auto w-full max-w-6xl pb-dock md:px-8 md:pt-8">
      <title>{`${t.tab} · Lossify`}</title>
      <InkPoster
        cover={cover}
        className="md:rounded-cover"
        footer={
          <Button variant="ink-outline" onClick={skip}>
            {t.skip}
          </Button>
        }
      >
        <h1 className="font-poster text-poster break-words">
          {t.hi({ given: givenName(me.user.name) })}
        </h1>
        <p className="mt-2 md:text-lg">
          {starting ? t.leadStarting({ club }) : t.lead({ club })}
        </p>
      </InkPoster>

      <ol
        data-ink={cover.ink}
        className="mt-10 grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-14 max-md:px-4 md:mt-14"
      >
        <Step
          number={1}
          title={t.parts}
          intro={starting ? t.partsWhyStarting : t.partsWhy}
        >
          <MyParts />
        </Step>
        <Step
          number={2}
          title={t.freeTime}
          intro={starting ? t.freeTimeWhyStarting : t.freeTimeWhy}
        >
          <FreeTimePanel />
        </Step>
        {starting ? (
          <Step number={3} title={t.club} intro={t.clubWhy}>
            <Button size="lg" onClick={finish}>
              {t.openClub}
            </Button>
          </Step>
        ) : (
          <Step number={3} title={t.done}>
            <ul className="grid max-w-prose list-disc gap-2 pl-5 marker:text-ink-text">
              <li>{t.shows(shows.map((show) => show.name))}</li>
              <li>{t.songs}</li>
              <li>{t.rehearsals}</li>
            </ul>
            <Button size="lg" className="mt-6" onClick={finish}>
              {t.toHome}
            </Button>
          </Step>
        )}
      </ol>
    </div>
  )
}

function Step({
  number,
  title,
  intro,
  children,
}: {
  number: number
  title: string
  intro?: string
  children: ReactNode
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[4rem_minmax(0,1fr)]">
      <span
        className="font-poster text-title text-ink-text max-md:hidden"
        aria-hidden="true"
      >
        {number}
      </span>
      <div className="min-w-0">
        <h2 className="font-poster text-section md:pt-1.5">
          <span className="text-ink-text md:hidden" aria-hidden="true">
            {number}{" "}
          </span>
          {title}
        </h2>
        {intro && <p className="mt-1 text-pretty">{intro}</p>}
        <div className="mt-4">{children}</div>
      </div>
    </li>
  )
}
