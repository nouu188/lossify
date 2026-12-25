import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { useDroppable } from "@dnd-kit/core"
import { GripVertical, UserRoundPlus } from "lucide-react"
import type { ReactNode } from "react"

import { PersonStack } from "@/components/shared/person-stack"
import { ReadinessMark } from "@/components/shared/readiness"
import { SongRow } from "@/components/shared/song-row"
import { Button } from "@/components/ui/button"
import type { SongDto } from "@/contracts/api"
import {
  countReadiness,
  needsPeople,
  partsOfMember,
  peopleOnSong,
} from "@/contracts/logic"
import { formatLength } from "@/lib/duration"
import { cn } from "@/lib/utils"
import { castLine, openParts } from "@/pages/show/lineup/cast"
import type { LineupContext } from "@/pages/show/lineup/lineup-context"
import type { LineupView } from "@/pages/show/lineup/lineup-view"
import { sectionDropId } from "@/pages/show/lineup/use-lineup-drag"
import { useTexts } from "@/texts"

/** The running order as rows: the phone layout, and the calm one on a laptop. */
export function LineupList({
  view,
  context,
}: {
  view: LineupView
  context: LineupContext
}) {
  return (
    <div className="space-y-10">
      {view.sections.map((section) => (
        <section key={section.id} aria-label={section.name}>
          <SectionDrop id={section.id} disabled={!context.canDrag}>
            {context.sectionHeader(section)}
            {context.sectionMenu(section)}
          </SectionDrop>
          <SortableContext
            items={section.songs.map((s) => s.id)}
            strategy={verticalListSortingStrategy}
            disabled={!context.canDrag}
          >
            <ul className="mt-1 divide-y divide-border/60">
              {section.songs.map((song) => (
                <Row
                  key={song.id}
                  song={song}
                  number={view.numbers[song.id]}
                  context={context}
                />
              ))}
            </ul>
          </SortableContext>
          {section.songs.length === 0 && <EmptySection context={context} />}
        </section>
      ))}
    </div>
  )
}

/** Lets a song be dropped on a section's heading: the only way into an empty section. */
function SectionDrop({
  id,
  disabled,
  children,
}: {
  id: string
  disabled: boolean
  children: ReactNode
}) {
  const { setNodeRef } = useDroppable({ id: sectionDropId(id), disabled })
  return (
    <div ref={setNodeRef} className="flex items-center justify-between gap-x-3">
      {children}
    </div>
  )
}

export function EmptySection({
  context: { canDrag, songs, isOver },
}: {
  context: LineupContext
}) {
  const words = useTexts("show").lineup.section
  return (
    <p className="py-3 text-sm text-muted-foreground">
      {isOver
        ? words.past
        : canDrag && songs.length > 0
          ? words.emptyHowTo
          : words.empty}
    </p>
  )
}

function Row({
  song,
  number,
  context,
}: {
  song: SongDto
  number: number
  context: LineupContext
}) {
  const t = useTexts("show")
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: song.id,
    disabled: !context.canDrag,
    attributes: { roleDescription: t.common.sortable },
  })
  const isMine =
    context.meId !== null && partsOfMember(song.parts, context.meId).length > 0
  const missing = openParts(song.parts)
  const people = peopleOnSong(song.parts).flatMap(
    (id) => context.member(id) ?? []
  )
  const readiness = countReadiness(song)
  const { isOver } = context
  const canCast =
    context.canManage &&
    !isOver &&
    !context.arranging &&
    needsPeople(song.parts)

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("bg-background", isDragging && "opacity-30")}
    >
      <SongRow
        to={context.songPath(song.id)}
        number={number}
        cover={song.cover}
        title={song.title}
        tone={song.tone}
        toneChange={song.toneChange}
        // The button in it is easier to hit than the line is high.
        className="[&_.truncate:has(button)]:overflow-visible"
        detail={
          <span className="flex items-center gap-2">
            {isMine && !isOver && (
              <ReadinessMark
                value={
                  song.takes.find((take) => take.memberId === context.meId)
                    ?.readiness ?? null
                }
              />
            )}
            {canCast ? (
              <NeedsButton
                song={song}
                parts={missing}
                onClick={() => context.chooseWhoPlays(song, missing[0])}
              />
            ) : (
              <span
                className={cn(
                  "line-clamp-3 min-w-0 leading-normal wrap-break-word whitespace-normal @max-[18rem]/song:line-clamp-none",
                  isMine && "font-medium text-foreground"
                )}
              >
                {castLine(
                  t,
                  song,
                  context.meId,
                  (id) => context.member(id)?.name
                ) ||
                  song.artist ||
                  (!isOver && t.lineup.nobodyYet)}
              </span>
            )}
          </span>
        }
        trailing={
          context.arranging ? (
            <DragHandle
              ref={setActivatorNodeRef}
              song={song}
              {...attributes}
              {...listeners}
            />
          ) : (
            <>
              <span className="hidden items-center gap-6 pl-6 text-sm text-muted-foreground lg:flex">
                <span className="w-24">
                  {!isOver &&
                    readiness.total > 0 &&
                    t.lineup.ready({
                      ready: readiness.ready,
                      people: readiness.total,
                    })}
                </span>
                <span className="w-10 text-right">
                  {song.durationSec !== null && formatLength(song.durationSec)}
                </span>
                <PersonStack
                  people={people}
                  max={4}
                  className="w-28 justify-end"
                />
              </span>
              {context.canDrag && (
                <DragHandle
                  ref={setActivatorNodeRef}
                  song={song}
                  {...attributes}
                  {...listeners}
                  className="ml-2"
                />
              )}
              {context.rowMenu(song)}
            </>
          )
        }
      />
    </li>
  )
}

/** What is missing is also the way to fix it: opens the cast at the first empty part. */
function NeedsButton({
  song,
  parts,
  onClick,
}: {
  song: SongDto
  /** None when nobody has said yet which parts the song has. */
  parts: string[]
  onClick: () => void
}) {
  const words = useTexts("show").lineup
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={words.needsSpoken({ parts, song: song.title })}
      // Above the link that covers the row.
      className="relative z-1 my-0.5 flex min-w-0 items-center gap-1.5 rounded-[0.875rem] bg-warning/15 px-2.5 py-1 text-left font-medium whitespace-normal text-warning-text transition-colors duration-(--duration-fast) after:absolute after:inset-x-0 after:-inset-y-2 hover:bg-warning/25"
    >
      <UserRoundPlus
        className="size-4 shrink-0 @max-[22rem]/song:hidden"
        aria-hidden="true"
      />
      <span className="min-w-0 break-words">{words.needs({ parts })}</span>
    </button>
  )
}

/** `data-handle-for` lets the drag put focus back here after the row has moved. */
export function DragHandle({
  song,
  className,
  ...props
}: { song: SongDto } & React.ComponentProps<typeof Button>) {
  const { drag } = useTexts("show").lineup
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={drag.handle({ song: song.title })}
      data-handle-for={song.id}
      className={cn(
        "cursor-grab touch-none text-muted-foreground active:cursor-grabbing",
        className
      )}
      {...props}
    >
      <GripVertical aria-hidden="true" />
    </Button>
  )
}
