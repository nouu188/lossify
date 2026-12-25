import { Link } from "react-router-dom"

import { BarList } from "@/components/charts/bar-list"
import { ChartFigure } from "@/components/charts/chart-figure"
import { DataTable } from "@/components/charts/data-table"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { Button } from "@/components/ui/button"
import type { InsightScope, StatsLoadDto } from "@/contracts/api"
import { loadAnswer, restSentence } from "@/pages/club/charts/sentences"
import { useTexts } from "@/texts"

const TOP = 8

/** Protects people who are on too much. It says nothing about how well or how fast anybody works. */
export function LoadChart({
  load,
  withoutSong,
  scope,
}: {
  load: StatsLoadDto[]
  withoutSong: number
  scope: InsightScope
}) {
  const { charts, units } = useTexts("club")
  const { load: t } = charts
  const shown = load.length <= TOP + 1 ? load : load.slice(0, TOP)
  const rest = load.slice(shown.length)
  return (
    <ChartFigure
      question={t.question}
      answer={loadAnswer(charts, load, withoutSong, scope)}
      action={
        withoutSong > 0 && (
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link to="/app/club/people?only=no-song#members" />}
            className="h-auto min-h-8 max-w-full py-1 whitespace-normal pointer-coarse:min-h-11"
          >
            {t.seeWithoutSong}
          </Button>
        )
      }
      table={
        <DataTable
          caption={t.caption}
          head={[t.head.person, t.head.songs, t.head.shows]}
          rows={load.map((p) => [p.name, p.songs, p.shows.length])}
        />
      }
    >
      <BarList
        label={t.list}
        max={load[0]?.songs ?? 0}
        rows={shown.map((person) => ({
          key: person.memberId,
          label: (
            <div className="flex items-center gap-2.5">
              <MemberAvatar
                name={person.name}
                avatarUrl={person.avatarUrl}
                size="sm"
              />
              <div className="min-w-0">
                {/* Their songs in the show that comes first. */}
                <Link
                  to={`/app/shows/${person.shows[0]}/people?person=${person.memberId}`}
                  className="font-semibold break-words underline-offset-4 hover:underline pointer-coarse:py-2.5"
                >
                  {person.name}
                </Link>
                {person.shows.length > 1 && (
                  <p className="text-sm text-muted-foreground">
                    {t.inShows(person.shows.length)}
                  </p>
                )}
              </div>
            </div>
          ),
          bars: [
            {
              parts: [{ tone: "count", value: person.songs }],
              text: units.songs(person.songs),
            },
          ],
        }))}
      />
      {rest.length > 0 && (
        <p className="mt-5 text-sm text-muted-foreground">
          {restSentence(charts, rest)}
        </p>
      )}
    </ChartFigure>
  )
}
