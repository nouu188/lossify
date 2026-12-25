import { useState } from "react"
import { Link } from "react-router-dom"

import { ChartFigure } from "@/components/charts/chart-figure"
import { DataTable } from "@/components/charts/data-table"
import { FoldButton } from "@/components/charts/fold-button"
import { Readout } from "@/components/charts/readout"
import { SplitBar } from "@/components/charts/split-bar"
import type { Tone } from "@/components/charts/tones"
import { useReadout } from "@/components/charts/use-readout"
import { Button } from "@/components/ui/button"
import type {
  InsightScope,
  ReadinessCountDto,
  StatsReadinessDto,
} from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { readinessAnswer } from "@/pages/club/charts/sentences"
import { useTexts } from "@/texts"

/** From done to unknown, so the ready ones of all shows start at the same line. */
const ANSWERS: { key: keyof ReadinessCountDto; tone: Tone }[] = [
  { key: "ready", tone: "best" },
  { key: "nearly", tone: "yes" },
  { key: "learning", tone: "some" },
  { key: "unsaid", tone: "none" },
]
const FOLDED = 6

export function ReadinessChart({
  shows,
  scope,
}: {
  shows: StatsReadinessDto[]
  scope: InsightScope
}) {
  const { charts } = useTexts("club")
  const { ready: t } = charts
  const format = useFormat()
  return (
    <ChartFigure
      question={shows.length === 1 ? t.questionOne : t.questionEach}
      answer={readinessAnswer(charts, shows, scope, format.daysUntil)}
      action={
        shows.length === 0 && (
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link to="/app/shows" />}
          >
            {t.openShows}
          </Button>
        )
      }
      table={
        <DataTable
          caption={t.caption}
          head={[t.head.show, ...ANSWERS.map(({ key }) => t.head[key])]}
          rows={shows.map((show) => [
            t.showOn({ show: show.name, day: format.dayOf(show.eventAt) }),
            ...ANSWERS.map(({ key }) => show[key]),
          ])}
        />
      }
    >
      <Bars shows={shows} />
    </ChartFigure>
  )
}

function Bars({ shows }: { shows: StatsReadinessDto[] }) {
  const { charts, shared } = useTexts("club")
  const { ready: t } = charts
  const format = useFormat()
  const [all, setAll] = useState(false)
  // One more row is no longer than the button that hides it.
  const shown =
    all || shows.length <= FOLDED + 1 ? shows : shows.slice(0, FOLDED)
  const { active, group, mark } = useReadout(shown.length)
  const picked = active === null ? shows : [shown[active]]
  const title =
    shows.length === 1
      ? t.whatPeopleSay
      : active !== null
        ? picked[0].name
        : t.together(shows.length)

  return (
    <>
      <Readout
        title={title}
        items={ANSWERS.map(({ key, tone }) => ({
          tone,
          label: t.legend[key],
          value: picked.reduce((sum, show) => sum + show[key], 0),
        }))}
      />
      <ul className="mt-5 grid gap-4" {...group}>
        {shown.map((show, i) => (
          <li key={show.spaceId}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <Link
                to={`/app/shows/${show.spaceId}/lineup`}
                className="min-w-0 py-1 font-semibold wrap-anywhere underline-offset-4 hover:underline pointer-coarse:py-2.5"
              >
                {show.name}
              </Link>
              <span className="text-sm text-muted-foreground">
                {format.countdown(show.eventAt)}
              </span>
            </div>
            <button
              {...mark(i)}
              aria-label={shared.chart.withNumbers({
                name: show.name,
                parts: ANSWERS.map(({ key }) => ({
                  value: show[key],
                  label: t.legend[key],
                })),
              })}
              className="block w-full cursor-default rounded-cover py-1 pointer-coarse:py-2"
            >
              <SplitBar
                parts={ANSWERS.map(({ key, tone }) => ({
                  tone,
                  value: show[key],
                }))}
              />
            </button>
          </li>
        ))}
      </ul>
      {shows.length > FOLDED + 1 && (
        <FoldButton
          open={all}
          all={t.allShows(shows.length)}
          onChange={setAll}
        />
      )}
    </>
  )
}
