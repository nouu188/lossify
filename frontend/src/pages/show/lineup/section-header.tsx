import { MoreHorizontal } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import {
  useDeleteSectionMutation,
  useMoveSectionMutation,
  useRenameSectionMutation,
} from "@/app/api/endpoints/songs"
import { PendingButton } from "@/components/shared/pending-button"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { notify } from "@/lib/notify"
import { problemMessage } from "@/lib/problem"
import type { LineupViewSection } from "@/pages/show/lineup/lineup-view"
import { checkSectionName } from "@/pages/show/lineup/section-name"
import { useTexts } from "@/texts"

/** A section's name and when it starts, or the form for another name. */
export function SectionHeader({
  sid,
  section,
  timing,
  renaming,
  onRenamed,
}: {
  sid: string
  section: LineupViewSection
  /** "About 19:45, 12 min" */
  timing: string
  renaming: boolean
  onRenamed: () => void
}) {
  if (renaming)
    return <RenameForm sid={sid} section={section} onDone={onRenamed} />
  return (
    <div className="flex min-h-10 min-w-0 flex-wrap content-center items-baseline gap-x-3">
      <h2 className="min-w-0 font-poster text-section wrap-anywhere">
        {section.name}
      </h2>
      <p className="text-sm text-muted-foreground">{timing}</p>
    </div>
  )
}

function RenameForm({
  sid,
  section,
  onDone,
}: {
  sid: string
  section: LineupViewSection
  onDone: () => void
}) {
  const t = useTexts("show")
  const words = t.lineup.section
  const [name, setName] = useState(section.name)
  const [invalid, setInvalid] = useState<string>()
  const [failure, setFailure] = useState<unknown>(null)
  const error =
    failure === null ? invalid : problemMessage(failure, words.notRenamed)
  const [rename, { isLoading }] = useRenameSectionMutation()
  const errorId = `rename-${section.id}-error`

  const submit = async () => {
    try {
      const checked = await checkSectionName(name)
      setFailure(null)
      setInvalid(checked.error)
      if (checked.error !== undefined) return
      if (checked.name !== section.name)
        await rename({
          sid,
          sectionId: section.id,
          body: { name: checked.name },
        }).unwrap()
      onDone()
    } catch (error) {
      if (!notify.refused(error, words.notRenamed)) setFailure(error)
    }
  }

  return (
    <form
      className="flex min-w-0 flex-1 flex-wrap items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="min-w-40 flex-1 sm:max-w-sm">
        <Input
          autoFocus
          aria-label={words.name}
          value={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return
            event.stopPropagation()
            onDone()
          }}
        />
        <FieldError id={errorId} message={error} />
      </div>
      <PendingButton type="submit" pending={isLoading}>
        {t.common.rename}
      </PendingButton>
      <Button variant="ghost" onClick={onDone}>
        {t.common.cancel}
      </Button>
    </form>
  )
}

/** Rename, move and delete a section. For show admins, in the same column as the menus of its songs. */
export function SectionMenu({
  sid,
  section,
  index,
  sectionCount,
  onAnnounce,
  renaming,
  onRename,
}: {
  sid: string
  section: LineupViewSection
  index: number
  sectionCount: number
  onAnnounce: (message: string) => void
  renaming: boolean
  onRename: () => void
}) {
  const t = useTexts("show")
  const words = t.lineup.section
  const about = { section: section.name }
  const button = useRef<HTMLButtonElement>(null)
  // The form goes when renaming ends, and the focus comes back to the menu it was opened from.
  const wasRenaming = useRef(false)
  useEffect(() => {
    if (wasRenaming.current && !renaming) button.current?.focus()
    wasRenaming.current = renaming
  }, [renaming])
  const [moveSection] = useMoveSectionMutation()
  const [deleteSection] = useDeleteSectionMutation()
  const songCount = section.songIds.length

  const move = async (direction: "up" | "down") => {
    try {
      await moveSection({
        sid,
        sectionId: section.id,
        body: { index: index + (direction === "up" ? -1 : 1) },
      }).unwrap()
      onAnnounce(
        direction === "up" ? words.movedUp(about) : words.movedDown(about)
      )
    } catch (error) {
      notify.failed(error, words.notMoved(about))
    }
  }
  const remove = async () => {
    try {
      await deleteSection({ sid, sectionId: section.id }).unwrap()
      notify.success(words.deleted(about))
    } catch (error) {
      notify.failed(error, words.notDeleted(about))
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            ref={button}
            variant="ghost"
            size="icon-sm"
            aria-label={words.menu(about)}
          />
        }
      >
        <MoreHorizontal aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={onRename}>
          {t.common.rename}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={index === 0}
          onClick={() => void move("up")}
        >
          {words.up}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={index >= sectionCount - 1}
          onClick={() => void move("down")}
        >
          {words.down}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={songCount > 0}
          onClick={() => void remove()}
        >
          {words.delete}
        </DropdownMenuItem>
        {songCount > 0 && (
          <p className="max-w-52 px-2 pt-1 pb-1.5 text-xs text-muted-foreground">
            {words.deleteFirst(songCount)}
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
