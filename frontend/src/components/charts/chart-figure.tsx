import { ChartColumn, Table2 } from "lucide-react"
import { useId, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/**
 * One question with its answer: the question as heading, the answer in words, and then the picture that proves it.
 * On wide screens words stand left and pictures right, so the answers read down the page like a list.
 */
export function ChartFigure({
  question,
  answer,
  action,
  extra,
  table,
  children,
}: {
  question: string
  answer: { headline?: ReactNode; text: string; note?: string }
  /** What to do about it, if anything. */
  action?: ReactNode
  /** Belongs to the answer and stays when the table replaces the picture. */
  extra?: ReactNode
  /** The same numbers as a table. Leave out when the picture is a table itself. */
  table?: ReactNode
  /** The picture. Left out while there is nothing to draw. */
  children?: ReactNode
}) {
  const t = useTexts()
  const id = useId()
  const [asTable, setAsTable] = useState(false)
  const drawn = answer.headline !== undefined
  const switchable = drawn && table !== undefined
  const Icon = asTable ? ChartColumn : Table2

  return (
    <figure
      aria-labelledby={id}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-6 py-10 first:pt-0 last:pb-0 md:py-12 print:break-inside-avoid",
        "lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]"
      )}
    >
      <figcaption>
        <h3 id={id} className="text-lg font-semibold">
          {question}
        </h3>
        <p className="mt-1 text-pretty break-words">
          {drawn && (
            <>
              <span className="mb-1 block font-poster text-section">
                {answer.headline}
              </span>{" "}
            </>
          )}
          {answer.text}
        </p>
        {answer.note && (
          <p className="mt-2 text-sm text-pretty text-muted-foreground">
            {answer.note}
          </p>
        )}
        {extra && <div className="mt-4">{extra}</div>}
        {(action || switchable) && (
          <div
            data-print="hide"
            className="mt-3 flex flex-wrap items-center gap-2"
          >
            {action}
            {switchable && (
              <Button
                variant="ghost"
                size="sm"
                className="first:-ml-3"
                onClick={() => setAsTable(!asTable)}
              >
                <Icon data-icon="inline-start" aria-hidden="true" />
                {asTable ? t.shared.chart.asChart : t.shared.chart.asTable}
              </Button>
            )}
          </div>
        )}
      </figcaption>
      {drawn && (
        <div className="min-w-0">{asTable && table ? table : children}</div>
      )}
    </figure>
  )
}
