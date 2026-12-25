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
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ArrowDown, ArrowUp, ChevronDown, GripVertical } from "lucide-react"
import { useId, useState } from "react"

import { CoverThumb } from "@/components/shared/cover-thumb"
import { LiveRegion } from "@/components/states/live-region"
import { Button } from "@/components/ui/button"
import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { orderForLessWaiting, peopleOnSong } from "@/contracts/logic"
import { useIsMobile } from "@/hooks/use-mobile"
import { memberName } from "@/lib/names"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

const alongTheList: Modifier = ({ transform }) => ({ ...transform, x: 0 })

/**
 * The picked songs in the order they are rehearsed. It decides who has to come early and who can leave. Folded on a
 * phone, where it would lie between the songs and the times, and most people keep the order in which they picked.
 */
export function RunOrder({
  songs,
  memberById,
  startLabels,
  durationMinutes,
  onReorder,
}: {
  songs: SongDto[]
  memberById: Map<string, SpaceMemberDto>
  /** Rough clock time each song starts, once a day is chosen. */
  startLabels: string[] | null
  durationMinutes: number
  onReorder: (songIds: string[]) => void
}) {
  const t = useTexts("show")
  const { order } = t.planner
  const canFold = useIsMobile()
  const [unfolded, setUnfolded] = useState(false)
  const isOpen = !canFold || unfolded
  const listId = useId()
  const [message, setMessage] = useState("")
  /** What "Less waiting" did, shown until the order changes again. */
  const [shortened, setShortened] = useState<{
    before: string[]
    after: string[]
    minutes: number
  } | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const ids = songs.map((s) => s.id)
  /** For the sentences that tell where a song is. */
  const at = (id: string | number, index: number) => ({
    song: songs.find((s) => s.id === id)?.title ?? "",
    place: index + 1,
    all: songs.length,
  })

  const move = (id: string, to: number) => {
    const from = ids.indexOf(id)
    if (to < 0 || to >= ids.length || from === to) return
    onReorder(arrayMove(ids, from, to))
    setMessage(order.moved(at(id, to)))
  }

  const lessWaiting = () => {
    const best = orderForLessWaiting(
      ids,
      Object.fromEntries(songs.map((s) => [s.id, s.parts]))
    )
    const minutes =
      Math.round((best.saved * durationMinutes) / songs.length / 5) * 5
    setShortened({ before: ids, after: best.songIds, minutes })
    if (best.saved > 0) onReorder(best.songIds)
  }
  const result =
    shortened && shortened.after.join() === ids.join() ? shortened : null
  const improved =
    result !== null && result.before.join() !== result.after.join()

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
      onReorder(
        arrayMove(
          ids,
          ids.indexOf(String(active.id)),
          ids.indexOf(String(over.id))
        )
      )
  }

  return (
    <section aria-labelledby="run-order">
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 id="run-order" className="text-lg font-semibold">
          {canFold ? (
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? listId : undefined}
              onClick={() => setUnfolded(!unfolded)}
              className="flex min-h-11 items-center gap-2 rounded-sm text-left"
            >
              {order.title}
              <ChevronDown
                className={cn(
                  "size-4 transition-transform duration-(--duration-base)",
                  isOpen && "rotate-180"
                )}
                aria-hidden="true"
              />
            </button>
          ) : (
            order.title
          )}
        </h3>
        {isOpen && songs.length > 2 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={lessWaiting}
          >
            {order.lessWaiting}
          </Button>
        )}
      </div>
      {!isOpen && (
        <p className="text-sm text-pretty text-muted-foreground">{order.why}</p>
      )}
      <div role="status">
        {isOpen && result && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
            {improved ? order.shortened(result) : order.alreadyBest}
            {improved && (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="px-1"
                onClick={() => onReorder(result.before)}
              >
                {t.common.undo}
              </Button>
            )}
          </p>
        )}
      </div>
      <LiveRegion message={message} />

      {isOpen && (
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
                  onMove={(by) => move(song.id, i + by)}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
    </section>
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
