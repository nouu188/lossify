import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react"
import { useRef, useState, type KeyboardEvent } from "react"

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
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

const MENU_ITEM = "pointer-coarse:min-h-11"

/** One part: drag it to its place, or rename, move and remove it from the menu. */
export function PartRow({
  part,
  players,
  isFirst,
  isLast,
  problemWith,
  onRename,
  onMove,
  onRemove,
}: {
  part: string
  /** People who say they can play it. Undefined: not known yet. */
  players: number | undefined
  isFirst: boolean
  isLast: boolean
  problemWith: (name: string) => string | null
  /** Called when renaming ends. The same name means it was cancelled. */
  onRename: (name: string) => void
  onMove: (by: 1 | -1) => void
  onRemove: () => void
}) {
  const { common, settings } = useTexts("club")
  const t = settings.parts
  const [renaming, setRenaming] = useState(false)
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: part,
    disabled: renaming,
    attributes: { roleDescription: common.sortable },
  })
  const endRename = (name: string) => {
    setRenaming(false)
    onRename(name)
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("bg-background", isDragging && "relative z-10 opacity-80")}
    >
      {renaming ? (
        <RenameForm
          part={part}
          problemWith={problemWith}
          onSave={endRename}
          onCancel={() => endRename(part)}
        />
      ) : (
        <div className="flex min-h-12 flex-wrap items-center gap-1">
          <Button
            ref={setActivatorNodeRef}
            variant="ghost"
            size="icon-sm"
            aria-label={t.drag({ part })}
            className="-ms-2 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical aria-hidden="true" />
          </Button>
          <span className="min-w-0 flex-1 basis-24 truncate font-semibold">
            {part}
          </span>
          <span className="ml-auto shrink-0 px-2 text-sm text-muted-foreground">
            {players !== undefined && t.players(players)}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.change({ part })}
                />
              }
            >
              <MoreHorizontal aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem
                className={MENU_ITEM}
                onClick={() => setRenaming(true)}
              >
                <Pencil aria-hidden="true" />
                {common.rename}
              </DropdownMenuItem>
              <DropdownMenuItem
                className={MENU_ITEM}
                disabled={isFirst}
                onClick={() => onMove(-1)}
              >
                <ArrowUp aria-hidden="true" />
                {t.moveUp}
              </DropdownMenuItem>
              <DropdownMenuItem
                className={MENU_ITEM}
                disabled={isLast}
                onClick={() => onMove(1)}
              >
                <ArrowDown aria-hidden="true" />
                {t.moveDown}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {/* A club always has one part. */}
              <DropdownMenuItem
                className={MENU_ITEM}
                variant="destructive"
                disabled={isFirst && isLast}
                onClick={onRemove}
              >
                <Trash2 aria-hidden="true" />
                {t.remove}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </li>
  )
}

function RenameForm({
  part,
  problemWith,
  onSave,
  onCancel,
}: {
  part: string
  problemWith: (name: string) => string | null
  onSave: (name: string) => void
  onCancel: () => void
}) {
  const { common, settings } = useTexts("club")
  const t = settings.parts
  const [name, setName] = useState(part)
  /** Until the name is changed. */
  const [refused, setRefused] = useState(false)
  const problem = refused ? problemWith(name) : null
  const input = useRef<HTMLInputElement>(null)

  return (
    <form
      className="grid gap-2 py-3"
      onKeyDown={(event: KeyboardEvent) => event.key === "Escape" && onCancel()}
      onSubmit={(event) => {
        event.preventDefault()
        if (problemWith(name)) {
          setRefused(true)
          input.current?.focus()
        } else onSave(name.trim())
      }}
    >
      <Input
        ref={input}
        autoFocus
        value={name}
        onChange={(event) => {
          setName(event.target.value)
          setRefused(false)
        }}
        aria-label={t.newName({ part })}
        aria-invalid={problem ? true : undefined}
        aria-describedby="rename-hint"
        autoComplete="off"
      />
      <div id="rename-hint" className="grid gap-1">
        <FieldError message={problem ?? undefined} />
        <p className="text-sm text-pretty text-muted-foreground">
          {t.renameText({ part })}
        </p>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          {t.saveName}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {common.cancel}
        </Button>
      </div>
    </form>
  )
}
