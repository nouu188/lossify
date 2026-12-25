import {
  ListOrdered,
  MoreHorizontal,
  Pencil,
  Radio,
  Trash2,
} from "lucide-react"
import { Link } from "react-router-dom"

import { InkPoster } from "@/components/shared/ink-poster"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { SpaceDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { useShowOver } from "@/hooks/use-show-over"
import { useTexts } from "@/texts"

/** On a phone of 360 px all three buttons have to fit in one row. */
const NARROW =
  "@max-[24rem]/poster:pr-3 @max-[24rem]/poster:has-data-[icon=inline-start]:pl-2.5"

/** The show's cover, opened flat: name, when and where, and the two ways to use it on the day. */
export function ShowHeader({
  space,
  canManage,
  isClubAdmin,
  onEdit,
  onDelete,
}: {
  space: SpaceDto
  canManage: boolean
  isClubAdmin: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const t = useTexts("show")
  const format = useFormat()
  const now = useNow()
  const isOver = useShowOver(space)
  // It stands at the start of its line. Only very large text breaks it, and then between two words, not in the year.
  const day = format.fullDate(space.eventAt).replaceAll("\u00a0", " ")

  return (
    <header>
      <InkPoster
        low
        cover={space.cover}
        className="md:rounded-cover"
        footer={
          <div className="flex flex-wrap items-center gap-2 @max-[24rem]/poster:gap-1">
            <Button
              variant="ink"
              className={NARROW}
              nativeButton={false}
              render={<Link to={`/app/shows/${space.id}/stage`} />}
            >
              <Radio data-icon="inline-start" aria-hidden="true" />
              {t.common.pages.stage}
            </Button>
            <Button
              variant="ink-outline"
              className={NARROW}
              nativeButton={false}
              render={<Link to={`/app/shows/${space.id}/setlist`} />}
            >
              <ListOrdered data-icon="inline-start" aria-hidden="true" />
              {t.show.printSetlist}
            </Button>
            {canManage && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ink-ghost"
                      size="icon"
                      aria-label={t.show.more}
                    />
                  }
                >
                  <MoreHorizontal aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-44">
                  <DropdownMenuItem onClick={onEdit}>
                    <Pencil aria-hidden="true" />
                    {t.show.edit}
                  </DropdownMenuItem>
                  {isClubAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={onDelete}
                      >
                        <Trash2 aria-hidden="true" />
                        {t.show.delete.action}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        }
      >
        <h1 className="font-poster text-[clamp(1.75rem,1.1rem+2.9vw,3.75rem)] leading-[1.12] break-words md:[@media(height<50rem)]:text-[2.25rem]">
          {space.name}
        </h1>
        <p className="mt-2 md:text-lg md:[@media(height<50rem)]:text-base">
          <time dateTime={space.eventAt} className="font-semibold">
            {day}, {format.time(space.eventAt)}
          </time>
          {space.venue && (
            <>
              , <span className="inline-block">{space.venue}</span>
            </>
          )}
        </p>
        <p className="md:text-lg md:[@media(height<50rem)]:text-base">
          {isOver
            ? t.show.over
            : t.show.onStage(format.daysUntil(space.eventAt, now))}
        </p>
      </InkPoster>
    </header>
  )
}
