import { MoreHorizontal } from "lucide-react"
import { useState } from "react"

import {
  useEditSortMutation,
  useRemoveSortMutation,
} from "@/app/api/endpoints/picture-sort"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { PictureSortDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { sendLabel, sendMessage } from "@/lib/send-message"
import { useTexts } from "@/texts"

/** What a show admin can do with the sorting. Only removing it asks first: that takes the work of everybody along. */
export function SortMenu({
  spaceId,
  sort,
  title,
  forEditor,
  onEdit,
  finalFocus,
}: {
  spaceId: string
  sort: PictureSortDto
  title: string
  /** The message for whoever edits the pictures. */
  forEditor: string
  onEdit: () => void
  /** Where the keyboard goes on when all of it is gone. */
  finalFocus: () => HTMLElement | null
}) {
  const t = useTexts("pictures")
  const words = t.sort
  const [edit] = useEditSortMutation()
  const [remove, { isLoading: isRemoving }] = useRemoveSortMutation()
  const [isAsking, setAsking] = useState(false)
  const isStopped = sort.state === "stopped"

  const setStopped = async (stops: boolean): Promise<boolean> => {
    try {
      await edit({ sid: spaceId, body: { isStopped: stops } }).unwrap()
      return true
    } catch (error) {
      notify.failed(error, words.full.notMoved, {
        retry: () => void setStopped(stops),
      })
      return false
    }
  }
  const stop = async (stops: boolean) => {
    if (await setStopped(stops))
      notify.undo(
        stops ? words.stopped : words.goesOn,
        () => void setStopped(!stops)
      )
  }
  const confirm = async () => {
    try {
      await remove({ sid: spaceId }).unwrap()
      setAsking(false)
    } catch (error) {
      notify.failed(error, words.remove.failed)
    }
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t.common.moreFor({ name: title })}
            />
          }
        >
          <MoreHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={onEdit}>
              {t.common.edit}
            </DropdownMenuItem>
            {sort.chosen > 0 && (
              <DropdownMenuItem onClick={() => void sendMessage(forEditor)}>
                {sendLabel(t.shared.send.editor)}
              </DropdownMenuItem>
            )}
            {sort.state !== "done" && (
              <DropdownMenuItem onClick={() => void stop(!isStopped)}>
                {isStopped ? words.menu.goOn : words.menu.stop}
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setAsking(true)}
          >
            {words.menu.remove}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={isAsking}
        onOpenChange={setAsking}
        title={words.remove.question}
        description={words.remove.why}
        confirmLabel={words.remove.action}
        cancelLabel={words.remove.keep}
        destructive
        pending={isRemoving}
        finalFocus={finalFocus}
        onConfirm={() => void confirm()}
      />
    </>
  )
}
