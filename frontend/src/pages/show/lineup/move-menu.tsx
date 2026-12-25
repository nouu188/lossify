import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  MoreHorizontal,
  Trash2,
  Undo2,
  UserRoundPen,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { LineupSection } from "@/contracts/api"
import { findSongLocation, shiftTarget } from "@/contracts/logic"
import type { MoveTarget } from "@/pages/show/lineup/use-lineup-actions"
import { useTexts } from "@/texts"

/** Who plays it, and every move without dragging. `data-menu-for` lets the page put focus back here after the row has moved. */
export function MoveMenu({
  songId,
  title,
  lineup,
  onCast,
  onMove,
  onReturn,
  onRemove,
}: {
  songId: string
  title: string
  lineup: LineupSection[]
  onCast: () => void
  onMove: (target: MoveTarget) => void
  onReturn: () => void
  onRemove: () => void
}) {
  const t = useTexts("show")
  const words = t.lineup.menu
  const earlier = shiftTarget(lineup, songId, -1)
  const later = shiftTarget(lineup, songId, 1)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={words.label({ song: title })}
            data-menu-for={songId}
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem onClick={onCast}>
          <UserRoundPen />
          {t.common.chooseWhoPlays}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={!earlier}
          onClick={() => earlier && onMove(earlier)}
        >
          <ArrowUp />
          {words.earlier}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!later}
          onClick={() => later && onMove(later)}
        >
          <ArrowDown />
          {words.later}
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <ArrowRightLeft />
            {words.toSection}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {lineup.map((section) => (
              <DropdownMenuItem
                key={section.id}
                onClick={() =>
                  onMove({
                    sectionId: section.id,
                    index: section.songIds.filter((id) => id !== songId).length,
                  })
                }
              >
                {words.endOf({ section: section.name })}
                {findSongLocation(lineup, songId)?.sectionId === section.id && (
                  <span className="ml-auto text-xs text-muted-foreground">
                    {words.current}
                  </span>
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onReturn}>
          <Undo2 />
          {words.toIdeas}
        </DropdownMenuItem>
        <DropdownMenuItem className="text-destructive-text" onClick={onRemove}>
          <Trash2 />
          {words.delete}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
