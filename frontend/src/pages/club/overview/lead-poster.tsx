import { ListOrdered, Radio } from "lucide-react"
import type { ReactNode } from "react"
import { Link } from "react-router-dom"

import { InkPoster } from "@/components/shared/ink-poster"
import { Button } from "@/components/ui/button"
import type { Cover, SpaceSummaryDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { cn } from "@/lib/utils"
import { CopyInviteButton } from "@/pages/club/copy-invite-button"
import type { FirstStep } from "@/pages/club/overview/first-steps"
import { NeedActions, NeedButton } from "@/pages/club/overview/need-button"
import type { Need } from "@/lib/needs"
import { useTexts } from "@/texts"

/** The page's one poster: a line above, the news in poster type, a sentence, what to do. */
function Poster({
  cover,
  above,
  title,
  text,
  big = false,
  children,
}: {
  cover: Cover
  above?: ReactNode
  title: ReactNode
  text: ReactNode
  /** For names, which are short. */
  big?: boolean
  /** The buttons. */
  children: ReactNode
}) {
  return (
    <InkPoster
      cover={cover}
      low
      className="max-md:-mx-4 max-md:-mt-6 md:rounded-cover"
      footer={<div className="flex flex-wrap gap-2">{children}</div>}
    >
      <h2 tabIndex={-1} className="outline-none">
        {above && (
          <span className="mb-1 block font-semibold break-words md:text-lg">
            {above}
          </span>
        )}
        <span
          className={cn(
            "block font-poster wrap-anywhere",
            big
              ? "text-[clamp(2rem,1.2rem+3.4vw,3.75rem)] leading-[1.08]"
              : "text-title"
          )}
        >
          {title}
        </span>
      </h2>
      <p className="mt-2 max-w-prose text-pretty md:text-lg">{text}</p>
    </InkPoster>
  )
}

/** The most urgent thing, on the cover of the show it is about. */
export function NeedPoster({
  need,
  clubCover,
}: {
  need: Need
  clubCover: Cover
}) {
  const { overview: t } = useTexts("club")
  const format = useFormat()
  const { show } = need
  return (
    <Poster
      cover={show?.cover ?? clubCover}
      above={
        show &&
        t.show({ show: show.name, days: format.daysUntil(show.eventAt) })
      }
      title={need.title}
      text={need.why}
    >
      <NeedActions need={need} variant="ink" size="default" />
    </Poster>
  )
}

/** The day has come: what to open now, and everything else after it. */
export function ShowDayPoster({ show }: { show: SpaceSummaryDto }) {
  const { common, overview: t } = useTexts("club")
  const format = useFormat()
  const path = `/app/shows/${show.id}`
  return (
    <Poster
      cover={show.cover}
      above={t.today.above({ time: format.time(show.eventAt) })}
      title={show.name}
      big
      text={show.venue || t.today.text}
    >
      <Button
        variant="ink"
        nativeButton={false}
        render={<Link to={`${path}/stage`} />}
      >
        <Radio data-icon="inline-start" aria-hidden="true" />
        {common.pages.stage}
      </Button>
      <Button
        variant="ink-outline"
        nativeButton={false}
        render={<Link to={`${path}/setlist`} />}
      >
        <ListOrdered data-icon="inline-start" aria-hidden="true" />
        {common.pages.setlist}
      </Button>
    </Poster>
  )
}

/** Nothing presses. `waiting`: there is something for a quiet evening. */
export function CalmPoster({
  show,
  waiting,
}: {
  show: SpaceSummaryDto
  waiting: boolean
}) {
  const { common, overview: t } = useTexts("club")
  const format = useFormat()
  return (
    <Poster
      cover={show.cover}
      above={t.show({
        show: show.name,
        days: format.daysUntil(show.eventAt),
      })}
      title={waiting ? t.calm.titleWaiting : t.calm.title}
      text={waiting ? t.calm.textWaiting : t.calm.text}
    >
      <Button
        variant="ink"
        nativeButton={false}
        render={<Link to={`/app/shows/${show.id}`} />}
      >
        {common.openShow}
      </Button>
    </Poster>
  )
}

/** A new club: the step it is at. */
export function StepPoster({
  wid,
  steps,
  clubCover,
}: {
  wid: string
  steps: FirstStep[]
  clubCover: Cover
}) {
  const t = useTexts("club")
  const at = steps.findIndex((step) => !step.done)
  const step = steps[at]
  return (
    <Poster
      cover={clubCover}
      above={t.overview.steps.above({ step: at + 1, all: steps.length })}
      title={step.title}
      text={step.text}
    >
      {step.kind === "invite" ? (
        <>
          <CopyInviteButton wid={wid} label={t.club.inviteLink.copy} />
          <NeedButton
            action={{
              label: t.common.addByEmail,
              to: "/app/club/people#by-email",
            }}
            variant="ink-outline"
            size="default"
          />
        </>
      ) : (
        step.action && (
          <NeedButton action={step.action} variant="ink" size="default" />
        )
      )}
    </Poster>
  )
}
