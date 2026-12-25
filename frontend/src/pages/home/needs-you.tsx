import { useId, useRef } from "react"
import { Link } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { CoverThumb } from "@/components/shared/cover-thumb"
import type { ClubOverviewDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useGlide } from "@/hooks/use-glide"
import { useNow } from "@/hooks/use-now"
import { useSmoothHeight } from "@/hooks/use-smooth-height"
import { needsOf, type Need } from "@/lib/needs"
import { cn } from "@/lib/utils"
import { FillFreeTimeButton } from "@/pages/availability/fill-free-time-button"
import { NeedButton } from "@/pages/club/overview/need-button"
import { needsOnHome } from "@/pages/home/home-needs"
import { useTexts } from "@/texts"

const keyOf = ({ kind, show, about = "" }: Need) =>
  `${kind}-${show?.id ?? "shows"}-${about}`

/** For people who run shows: what those need next, most urgent first. Nothing at all when nothing is due. */
export function NeedsYou({
  overview,
  onPoster,
  settledAbove = [],
  className,
}: {
  overview: ClubOverviewDto
  /** The show whose rehearsal is going on right above this. */
  onPoster?: string
  /** Rehearsals whose time the reader can set further up. */
  settledAbove?: string[]
  className?: string
}) {
  const t = useTexts()
  const id = useId()
  const now = useNow()
  const format = useFormat()
  const { memberId } = useSession()
  const { shown, more } = needsOnHome(
    needsOf(t, overview, {
      now,
      format,
      meId: memberId,
    }).filter(
      ({ kind, show, about = "" }) =>
        (kind !== "now" || show?.id !== onPoster) &&
        (kind !== "settle" || !settledAbove.includes(about))
    )
  )
  // Somebody answers while the reader looks: the line goes, and the page closes the gap.
  const box = useRef<HTMLDivElement>(null)
  const order = shown.map(keyOf).join()
  useGlide(box, order)
  useSmoothHeight(box, order)
  const manyShows = overview.shows.length > 1

  return (
    <div ref={box} className="relative">
      {shown.length > 0 && (
        <section aria-labelledby={id} className={className}>
          <h2 id={id} className="font-poster text-section">
            {t.home.needsTitle(overview.shows.length)}
          </h2>
          <ul className="mt-1 divide-y">
            {shown.map((need, i) => (
              <NeedLine
                key={keyOf(need)}
                need={need}
                isFirst={i === 0}
                manyShows={manyShows}
              />
            ))}
          </ul>
          {more > 0 && (
            <Link
              to="/app/club"
              className="inline-flex min-h-11 items-center font-medium underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground"
            >
              {t.home.moreInClub(more)}
            </Link>
          )}
        </section>
      )}
    </div>
  )
}

/** These say something that changes what to do; the others are clear from their title. */
const WITH_WHY: Need["kind"][] = ["now", "clash", "settle"]

function NeedLine({
  need,
  isFirst,
  manyShows,
}: {
  need: Need
  isFirst: boolean
  manyShows: boolean
}) {
  const id = useId()
  const { show, kind } = need
  // Two rehearsals at once name both shows themselves.
  const showName = manyShows && kind !== "clash" ? show?.name : undefined
  const why = WITH_WHY.includes(kind) ? need.why : undefined
  return (
    <li
      data-glide={keyOf(need)}
      className="flex flex-wrap items-center gap-x-6 gap-y-2.5 py-3.5"
    >
      <div className="flex min-w-0 grow basis-full items-start gap-3 md:basis-0 md:items-center">
        {manyShows && show && <CoverThumb cover={show.cover} size="sm" />}
        <div className="min-w-0">
          <h3 id={id} className="leading-snug font-semibold text-pretty">
            {need.who ? (
              <Link
                to={need.who}
                className={cn(
                  "underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground",
                  // The finger gets a full line without the text moving.
                  "relative pointer-coarse:before:absolute pointer-coarse:before:-inset-x-1 pointer-coarse:before:-inset-y-3"
                )}
              >
                {need.title}
              </Link>
            ) : (
              need.title
            )}
          </h3>
          {(showName || why) && (
            <p className="mt-0.5 text-sm text-pretty break-words text-muted-foreground">
              {[showName, why].filter(Boolean).join(". ")}
            </p>
          )}
        </div>
      </div>
      <div
        // Under the text, not under the cover.
        className={cn(
          "flex flex-wrap gap-2",
          manyShows && show && "max-md:ml-13"
        )}
      >
        <NeedButton
          action={need.action}
          variant={isFirst ? "default" : "outline"}
          size="sm"
          aria-describedby={id}
        />
        {need.fill && (
          <FillFreeTimeButton
            people={need.fill}
            variant="ghost"
            aria-describedby={id}
          />
        )}
      </div>
    </li>
  )
}
