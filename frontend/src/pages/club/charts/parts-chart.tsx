import { useState } from "react"
import { Link } from "react-router-dom"

import { BarList } from "@/components/charts/bar-list"
import { ChartFigure } from "@/components/charts/chart-figure"
import { DataTable } from "@/components/charts/data-table"
import { FoldButton } from "@/components/charts/fold-button"
import { Readout } from "@/components/charts/readout"
import { Button } from "@/components/ui/button"
import type { InsightScope, StatsPartDto } from "@/contracts/api"
import {
  isShort,
  partsAnswer,
  partsByNeed,
} from "@/pages/club/charts/sentences"
import { useTexts } from "@/texts"

const FOLDED = 8

export function PartsChart({
  parts,
  scope,
}: {
  parts: StatsPartDto[]
  scope: InsightScope
}) {
  const { charts, common, units } = useTexts("club")
  const { parts: t } = charts
  const [all, setAll] = useState(false)
  const needed = partsByNeed(parts)
  const shown =
    all || needed.length <= FOLDED + 1 ? needed : needed.slice(0, FOLDED)
  const unused = parts.filter((p) => p.songs === 0)
  const [first] = needed
  const someFit = needed.some((p) => p.people > p.chose)

  return (
    <ChartFigure
      question={t.question}
      answer={partsAnswer(charts, parts, scope)}
      action={
        first &&
        first.open > 0 && (
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={
              <Link
                to={
                  !isShort(first)
                    ? `/app/shows/${first.openIn}/lineup?todo=unassigned`
                    : scope === "club"
                      ? "/app/club/people#invite"
                      : `/app/club/people?find=${encodeURIComponent(first.name)}`
                }
              />
            }
          >
            {!isShort(first)
              ? common.chooseWhoPlays
              : scope === "club"
                ? common.invitePeople
                : t.findPeople}
          </Button>
        )
      }
      table={
        <DataTable
          caption={t.caption}
          head={[
            t.head.part,
            t.head.songs,
            t.head.open,
            t.head.people,
            t.head.chose,
          ]}
          rows={[...needed, ...unused].map((p) => [
            p.name,
            p.songs,
            p.open,
            p.people,
            p.chose,
          ])}
        />
      }
    >
      <Readout
        title={t.legendTitle}
        items={[
          { tone: "count", label: t.legend.songs },
          { tone: "none", label: t.legend.open },
          { tone: "yes", label: t.legend.chose },
          ...(someFit ? [{ tone: "some" as const, label: t.legend.fits }] : []),
        ]}
      />
      <div className="mt-5">
        <BarList
          label={t.list}
          max={Math.max(...needed.flatMap((p) => [p.songs, p.people]))}
          rows={shown.map((part) => ({
            key: part.name,
            label: (
              <>
                <p className="font-semibold break-words">{part.name}</p>
                {part.open > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {t.status({
                      short: isShort(part),
                      open: part.open,
                      songs: part.songs,
                    })}
                  </p>
                )}
              </>
            ),
            bars: [
              {
                parts: [
                  { tone: "count", value: part.songs - part.open },
                  { tone: "none", value: part.open },
                ],
                text: units.songs(part.songs),
              },
              {
                parts: [
                  { tone: "yes", value: part.chose },
                  { tone: "some", value: part.people - part.chose },
                ],
                text:
                  part.people === 0 ? t.nobodyCan : units.people(part.people),
              },
            ],
          }))}
        />
      </div>
      {needed.length > FOLDED + 1 && (
        <FoldButton
          open={all}
          all={t.allParts(needed.length)}
          onChange={setAll}
        />
      )}
    </ChartFigure>
  )
}
