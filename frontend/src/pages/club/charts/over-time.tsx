import { Link } from "react-router-dom"

import { ChartFigure } from "@/components/charts/chart-figure"
import { ColumnChart } from "@/components/charts/column-chart"
import { DataTable } from "@/components/charts/data-table"
import { Meter } from "@/components/charts/meter"
import type { Tone } from "@/components/charts/tones"
import { Button } from "@/components/ui/button"
import type {
  ClubStatsDto,
  StatsJoinedBinDto,
  StatsRehearsalBinDto,
} from "@/contracts/api"
import { nameBins } from "@/pages/club/charts/bins"
import {
  aiAnswer,
  allowanceSentence,
  answersOf,
  joinedAnswer,
  rehearsalsAnswer,
} from "@/pages/club/charts/sentences"
import { useTexts } from "@/texts"

const ANSWERS: { key: "yes" | "late" | "no" | "silent"; tone: Tone }[] = [
  { key: "yes", tone: "yes" },
  { key: "late", tone: "late" },
  { key: "no", tone: "no" },
  { key: "silent", tone: "none" },
]

type Range = Pick<ClubStatsDto, "range">

export function RehearsalsChart({
  bins,
  range,
  scope,
}: Range & { bins: StatsRehearsalBinDto[] } & Pick<ClubStatsDto, "scope">) {
  const texts = useTexts("club")
  const { rehearsals: t, time } = texts.charts
  const period = { range, bins: bins.length }
  const columns = nameBins(texts, bins, range).map((bin, i) => ({
    ...bin,
    values: ANSWERS.map(({ key }) => bins[i][key]),
  }))
  return (
    <ChartFigure
      question={t.question}
      answer={rehearsalsAnswer(texts.charts, bins, period, scope)}
      table={
        <DataTable
          caption={t.caption(period)}
          head={[
            time.head[range],
            ...ANSWERS.map(({ key }) => t.head[key]),
            t.head.rehearsals,
          ]}
          rows={columns.map((column, i) => [
            column.name,
            ...column.values,
            bins[i].rehearsals,
          ])}
        />
      }
    >
      <ColumnChart
        label={t.caption(period)}
        columns={columns}
        series={ANSWERS.map(({ key, tone }) => ({
          tone,
          label: t.legend[key],
        }))}
        atRest={t.together({
          period,
          rehearsals: bins.reduce((n, b) => n + b.rehearsals, 0),
        })}
        sentence={(i) =>
          t.bar({
            name: columns[i].name,
            running: columns[i].open === true,
            rehearsals: bins[i].rehearsals,
            called: answersOf(bins[i]),
          })
        }
      />
    </ChartFigure>
  )
}

export function JoinedChart({
  bins,
  range,
}: Range & { bins: StatsJoinedBinDto[] }) {
  const texts = useTexts("club")
  const { joined: t, time } = texts.charts
  const period = { range, bins: bins.length }
  const columns = nameBins(texts, bins, range).map((bin, i) => ({
    ...bin,
    values: [bins[i].joined],
  }))
  const answer = joinedAnswer(texts.charts, bins, period)
  return (
    <ChartFigure
      question={t.question}
      answer={answer}
      action={
        answer.headline === undefined && (
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link to="/app/club/people#invite" />}
          >
            {texts.common.invitePeople}
          </Button>
        )
      }
      table={
        <DataTable
          caption={t.caption(period)}
          head={[time.head[range], t.head.joined, t.head.total]}
          rows={columns.map((column, i) => [
            column.name,
            bins[i].joined,
            bins[i].total,
          ])}
        />
      }
    >
      <ColumnChart
        label={t.caption(period)}
        columns={columns}
        series={[{ tone: "count", label: t.head.joined }]}
        atRest={t.together[range]}
        sentence={(i) =>
          t.bar({
            name: columns[i].name,
            running: columns[i].open === true,
            joined: bins[i].joined,
            total: bins[i].total,
          })
        }
      />
    </ChartFigure>
  )
}

export function AiChart({
  ai,
  range,
}: Range & { ai: NonNullable<ClubStatsDto["ai"]> }) {
  const texts = useTexts("club")
  const { ai: t, time } = texts.charts
  // Older records are deleted, so there can be fewer bars than in the other charts.
  const period = { range, bins: ai.bins.length }
  const columns = nameBins(texts, ai.bins, range).map((bin, i) => ({
    ...bin,
    values: [ai.bins[i].messages],
  }))
  return (
    <ChartFigure
      question={t.question}
      answer={aiAnswer(texts.charts, ai, period)}
      extra={
        ai.monthShare > 0 && (
          <Meter
            share={ai.monthShare}
            label={allowanceSentence(texts.charts, ai.monthShare)}
            tight={ai.monthShare >= 0.8}
          />
        )
      }
      table={
        <DataTable
          caption={t.caption(period)}
          head={[time.head[range], t.head.messages]}
          rows={columns.map((column) => [column.name, ...column.values])}
        />
      }
    >
      <ColumnChart
        label={t.caption(period)}
        columns={columns}
        series={[{ tone: "count", label: t.head.messages }]}
        atRest={t.together[range]}
        sentence={(i) =>
          t.bar({
            name: columns[i].name,
            running: columns[i].open === true,
            messages: ai.bins[i].messages,
          })
        }
      />
    </ChartFigure>
  )
}
