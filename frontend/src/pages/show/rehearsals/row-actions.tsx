import {
  CalendarSearch,
  CalendarX2,
  Copy,
  MoreHorizontal,
  Pencil,
  Share,
  Trash2,
} from "lucide-react"
import { Link } from "react-router-dom"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { RehearsalDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useCameFrom } from "@/hooks/use-way-back"
import { canShare } from "@/lib/clipboard"
import { sendLabel } from "@/lib/send-message"
import { newsName } from "@/pages/show/rehearsals/rehearsal-model"
import type { RowContext } from "@/pages/show/rehearsals/row-context"
import { removalOf } from "@/pages/show/rehearsals/use-rehearsal-actions"
import { useTexts } from "@/texts"

/** Sits in the top right corner, so nothing below the first line has to make room for it. Very large text has no corner free. */
export function RowActions({
  rehearsal: r,
  manage,
  now,
}: {
  rehearsal: RehearsalDto
  manage: NonNullable<RowContext["manage"]>
  now: number
}) {
  const t = useTexts("show")
  const format = useFormat()
  const cameFrom = useCameFrom()
  const isOver = Date.parse(r.endsAt) <= now
  const isAhead = Date.parse(r.startsAt) > now
  const editPath = `/app/shows/${r.spaceId}/rehearsals/${r.id}/edit`
  const day = format.dayOf(r.startsAt)
  return (
    <div className="absolute -top-1 -right-2 flex items-center @max-[12rem]:static">
      {!isOver && (
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={
            <Link
              to={editPath}
              state={cameFrom}
              aria-label={t.rehearsals.editOn(day)}
            />
          }
        >
          {t.common.edit}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t.rehearsals.moreOn(day)}
            />
          }
        >
          <MoreHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {isAhead && (
            <DropdownMenuItem
              render={
                <Link
                  to={`/app/shows/${r.spaceId}/rehearsals/${r.id}/again`}
                  state={cameFrom}
                />
              }
            >
              <CalendarSearch aria-hidden="true" />
              {t.polls.again.choose}
            </DropdownMenuItem>
          )}
          {isOver ? (
            <DropdownMenuItem render={<Link to={editPath} state={cameFrom} />}>
              <Pencil aria-hidden="true" />
              {t.rehearsals.edit}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => manage.onSend(r)}>
              {canShare() ? (
                <Share aria-hidden="true" />
              ) : (
                <Copy aria-hidden="true" />
              )}
              {sendLabel(newsName(t, r, now))}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => manage.onDelete(r)}
          >
            {isOver ? (
              <Trash2 aria-hidden="true" />
            ) : (
              <CalendarX2 aria-hidden="true" />
            )}
            {t.rehearsals.removal[removalOf(r, now)].action}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
