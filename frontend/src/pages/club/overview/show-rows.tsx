import { useState, type ReactNode } from "react"
import { Link } from "react-router-dom"

import { FoldButton } from "@/components/charts/fold-button"
import { SplitBar } from "@/components/charts/split-bar"
import { CoverThumb } from "@/components/shared/cover-thumb"
import type { InsightScope, OverviewShowDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { rehearsalAnswers } from "@/lib/answer-summary"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

const FOLDED = 6

/** Every show ahead with the three things that make it ready: songs with their people, practice, rehearsals. */
export function ShowRows({
  shows,
  scope,
}: {
  shows: OverviewShowDto[]
  scope: InsightScope
}) {
  const { shows: t } = useTexts("club").overview
  const [all, setAll] = useState(false)
  if (shows.length === 0) return null
  const foldable = shows.length > FOLDED + 1
  const shown = all || !foldable ? shows : shows.slice(0, FOLDED)
  return (
    <section aria-labelledby="shows-ahead">
      <h2 id="shows-ahead" className="font-poster text-section">
        {scope === "shows" ? t.yours(shows.length) : t.title}
      </h2>
      <ul className="mt-1 divide-y">
        {shown.map((item) => (
          <ShowRow key={item.space.id} item={item} />
        ))}
      </ul>
      {foldable && (
        <FoldButton open={all} all={t.all(shows.length)} onChange={setAll} />
      )}
    </section>
  )
}

function ShowRow({ item }: { item: OverviewShowDto }) {
  const texts = useTexts("club")
  const { shows: t } = texts.overview
  const format = useFormat()
  const now = useNow()
  const { space: show, needPeople, readySongs, silent } = item
  const path = `/app/shows/${show.id}`
  const songs = show.lineupCount
  const next = item.rehearsals[0]
  const [choosing] = item.polls
  return (
    <li className="@container py-5">
      <Link
        to={path}
        className="group flex flex-wrap items-start gap-x-3.5 gap-y-2 rounded-lg outline-offset-4"
      >
        <CoverThumb cover={show.cover} />
        <div className="min-w-0 flex-1 @max-[16rem]:order-last @max-[16rem]:basis-full">
          <h3 className="text-lg leading-snug font-semibold break-words group-hover:underline group-hover:underline-offset-4">
            {show.name}
          </h3>
          <p className="text-sm break-words text-muted-foreground">
            {format.dayShort(show.eventAt)}, {format.time(show.eventAt)}
            {show.venue && `, ${show.venue}`}
          </p>
        </div>
        <DaysLeft days={format.daysUntil(show.eventAt, now)} />
      </Link>
      <dl className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-x-6 text-sm @lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,1.25fr)] @lg:ps-16.5">
        <Fact
          label={t.songs}
          to={`${path}/lineup${needPeople > 0 ? "?todo=unassigned" : ""}`}
          fact={t.songsFact({ songs, needPeople })}
        />
        <Fact
          label={t.practice}
          to={songs > 0 ? `${path}/people` : undefined}
          fact={t.practiceFact({ songs, ready: readySongs })}
          more={silent > 0 && t.silent(silent)}
        >
          {/* Without a ready song it would be an empty box. */}
          {readySongs > 0 && (
            <SplitBar
              thin
              className="mt-1.5"
              parts={[
                { tone: "best", value: readySongs },
                { tone: "none", value: songs - readySongs },
              ]}
            />
          )}
        </Fact>
        {next ? (
          <Fact
            label={t.rehearsal}
            to={`${path}/rehearsals?answers=${next.id}`}
            fact={`${format.dayShort(next.startsAt)}, ${format.time(next.startsAt)}`}
            more={rehearsalAnswers(texts, next)}
          />
        ) : (
          <Fact
            label={t.rehearsal}
            to={choosing && `${path}/rehearsals?answers=${choosing.id}`}
            fact={choosing ? texts.shared.poll.title : t.noRehearsal}
          />
        )}
      </dl>
    </li>
  )
}

/** One fact, and the way to where it can change. On a phone the label stands left of it, with more room above it. */
function Fact({
  label,
  to,
  fact,
  more,
  children,
}: {
  label: string
  to?: string
  fact: ReactNode
  more?: ReactNode
  children?: ReactNode
}) {
  const words = (
    <>
      <span className="block font-medium underline-offset-4 group-hover/fact:underline">
        {fact}
      </span>
      {more && (
        <span className="block text-pretty text-muted-foreground">{more}</span>
      )}
      {children}
    </>
  )
  const room = "block py-1.5 pointer-coarse:py-3"
  // Under its label the fact needs no room above it.
  const below = "@max-[16rem]:pt-0! @lg:pt-0!"
  return (
    <div className="grid min-w-0 grid-cols-[5rem_minmax(0,1fr)] gap-x-3 @max-[16rem]:block @lg:block">
      <dt
        className={cn(
          "text-muted-foreground @max-[16rem]:pb-0! @lg:pb-0!",
          room
        )}
      >
        {label}
      </dt>
      <dd className="min-w-0 break-words">
        {to ? (
          <Link to={to} className={cn("group/fact rounded-sm", room, below)}>
            {words}
          </Link>
        ) : (
          <span className={cn(room, below)}>{words}</span>
        )}
      </dd>
    </div>
  )
}

function DaysLeft({ days }: { days: number }) {
  const { shows: t } = useTexts("club").overview
  return (
    <span className="flex shrink-0 flex-col items-center text-center @max-[16rem]:flex-row @max-[16rem]:items-baseline @max-[16rem]:gap-1.5">
      {days <= 0 ? (
        <span className="font-poster text-xl leading-[1.3]">{t.today}</span>
      ) : (
        t.daysLeft({
          days,
          big: (words) => (
            <span className="font-poster text-3xl leading-[1.1]">{words}</span>
          ),
          small: (words) => (
            <span className="text-xs leading-none font-medium text-muted-foreground">
              {words}
            </span>
          ),
        })
      )}
    </span>
  )
}
