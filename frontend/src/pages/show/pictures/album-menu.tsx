import { MoreHorizontal } from "lucide-react"
import type { Ref } from "react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { sendLabel, sendMessage } from "@/lib/send-message"
import { useTexts } from "@/texts"

/**
 * What an admin can do with an album. Nothing here asks first: Undo brings an album back, and Drive keeps everything.
 * Only an album that others have sorted does, in album-section.tsx.
 * It stays, unseen, while the name is changed: a menu that goes while it closes hands the focus to whatever had it
 * before.
 */
export function AlbumMenu({
  ref,
  className,
  title,
  message,
  isListed,
  onAddHere,
  onRename,
  onSort,
  onRemove,
}: {
  ref: Ref<HTMLButtonElement>
  className?: string
  title: string
  /** For the group chat. */
  message: string
  /** A folder that shows as squares like any other album: say where its pictures come from. */
  isListed: boolean
  /** Left out for a folder. */
  onAddHere?: () => void
  onRename: () => void
  /** Left out where there is nothing to sort, or a button for it. */
  onSort?: () => void
  onRemove: () => void
}) {
  const t = useTexts("pictures")
  const words = t.pictures.album
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            ref={ref}
            variant="ghost"
            size="icon-sm"
            className={className}
            aria-label={t.common.moreFor({ name: title })}
          />
        }
      >
        <MoreHorizontal aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          {isListed && (
            <DropdownMenuLabel className="text-xs font-normal text-pretty text-muted-foreground">
              {words.fromDrive}
            </DropdownMenuLabel>
          )}
          {onAddHere && (
            <DropdownMenuItem onClick={onAddHere}>
              {words.addHere}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={onRename}>
            {t.common.rename}
          </DropdownMenuItem>
          {onSort && (
            <DropdownMenuItem onClick={onSort}>
              {t.sort.together}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => void sendMessage(message)}>
            {sendLabel(t.shared.send.pictures)}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={onRemove}>
          {words.remove}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
