import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type Modifier,
} from "@dnd-kit/core"
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react"

import { CoverThumb } from "@/components/shared/cover-thumb"
import { Button } from "@/components/ui/button"
import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { peopleOnSong } from "@/contracts/logic"
import { memberName } from "@/lib/names"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

const alongTheList: Modifier = ({ transform }) => ({ ...transform, x: 0 })

export interface PlaceOf {
  song: string
  place: number
  all: number
}

/** The songs of RunOrder. Dragging is a lot of code, so it comes after the page. */
export function RunOrderList({
  id: listId,
  songs,
  memberById,
  startLabels,
  at,
  onMove,
  onDrop,
}: {
  id: string
  songs: SongDto[]
  memberById: Map<string, SpaceMemberDto>
  startLabels: string[] | null
  /** For the sentences that tell where a song is. */
  at: (id: string | number, index: number) => PlaceOf
  /** By one, with its buttons. */
  onMove: (id: string, to: number) => void
  onDrop: (id: string, to: number) => void
}) {
  const t = useTexts("show")
  const { order } = t.planner
  const ids = songs.map((s) => s.id)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      order.pickedUp(at(active.id, ids.indexOf(String(active.id)))),
    onDragOver: ({ active, over }) =>
      over
        ? order.over(at(active.id, ids.indexOf(String(over.id))))
        : undefined,
    onDragEnd: ({ active, over }) =>
      order.moved(at(active.id, ids.indexOf(String((over ?? active).id)))),
    onDragCancel: ({ active }) =>
      order.stays(at(active.id, ids.indexOf(String(active.id)))),
  }
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id)
      onDrop(String(active.id), ids.indexOf(String(over.id)))
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[alongTheList]}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: order.instructions,
        },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol id={listId} className="mt-2">
          {songs.map((song, i) => (
            <RunOrderItem
              key={song.id}
              song={song}
              startLabel={startLabels?.[i]}
              people={peopleOnSong(song.parts).map((id) =>
                memberName(t, memberById, id)
              )}
              isFirst={i === 0}
              isLast={i === songs.length - 1}
              onMove={(by) => onMove(song.id, i + by)}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  )
}

function RunOrderItem({
  song,
  startLabel,
  people,
  isFirst,
  isLast,
  onMove,
}: {
  song: SongDto
  startLabel: string | undefined
  people: string[]
  isFirst: boolean
  isLast: boolean
  onMove: (by: 1 | -1) => void
}) {
  const {
    common,
    planner: { order, songs },
  } = useTexts("show")
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: song.id,
    attributes: { roleDescription: common.sortable },
    transition: { duration: 260, easing: "var(--ease-drop)" },
  })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "flex items-center gap-2 rounded-lg bg-background py-1.5 sm:gap-3",
        isDragging && "relative z-10 shadow-lg ring-1 ring-foreground/10"
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={order.drag({ song: song.title })}
        className="-ml-1.5 grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
      >
        <GripVertical className="size-5" aria-hidden="true" />
      </button>
      {startLabel && (
        <span className="w-11 shrink-0 text-sm font-semibold">
          {startLabel}
        </span>
      )}
      <CoverThumb cover={song.cover} size="sm" className="max-sm:hidden" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">{song.title}</p>
        <p className="line-clamp-2 text-sm text-muted-foreground">
          {people.length > 0 ? people.join(", ") : songs.nobodyOnIt}
        </p>
      </div>
      <div className="flex shrink-0">
        <MoveButton
          label={order.moveUp({ song: song.title })}
          atEnd={isFirst}
          onClick={() => onMove(-1)}
        >
          <ArrowUp aria-hidden="true" />
        </MoveButton>
        <MoveButton
          label={order.moveDown({ song: song.title })}
          atEnd={isLast}
          onClick={() => onMove(1)}
        >
          <ArrowDown aria-hidden="true" />
        </MoveButton>
      </div>
    </li>
  )
}

/** Stays focusable at the ends of the list, so a keyboard user can move a song all the way. */
function MoveButton({
  label,
  atEnd,
  onClick,
  children,
}: {
  label: string
  atEnd: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      data-density="compact"
      aria-label={label}
      aria-disabled={atEnd || undefined}
      onClick={onClick}
      className="aria-disabled:opacity-30 pointer-coarse:h-11 pointer-coarse:w-9"
    >
      {children}
    </Button>
  )
}
