import { useDroppable } from "@dnd-kit/core"
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Plus } from "lucide-react"
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
} from "react"
import { Link } from "react-router-dom"

import { CoverThumb } from "@/components/shared/cover-thumb"
import { ToneShift } from "@/components/shared/tone-shift"
import { Button } from "@/components/ui/button"
import type { SongDto } from "@/contracts/api"
import { countReadiness } from "@/contracts/logic"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { useCameFrom } from "@/hooks/use-way-back"
import { formatLength } from "@/lib/duration"
import { memberName } from "@/lib/names"
import { moves } from "@/lib/slide-into-place"
import { cn } from "@/lib/utils"
import { comeIntoView } from "@/pages/show/lineup/come-into-view"
import type { LineupContext } from "@/pages/show/lineup/lineup-context"
import { DragHandle, EmptySection } from "@/pages/show/lineup/lineup-list"
import type {
  LineupView,
  LineupViewSection,
} from "@/pages/show/lineup/lineup-view"
import { partFor } from "@/pages/show/lineup/part-columns"
import { PartHeading } from "@/pages/show/lineup/part-heading"
import { sectionDropId } from "@/pages/show/lineup/use-lineup-drag"
import { CastPicker } from "@/pages/song/edit/cast-picker"
import { useTexts } from "@/texts"

/** Number, handle and song stay put while the parts scroll sideways. */
const PINNED = "sticky left-0 z-1 bg-background"
/** So does the menu, on the other side. While something is hidden behind it, the cells before it fade out. */
const PINNED_END =
  "sticky right-0 z-1 bg-background before:pointer-events-none before:absolute before:inset-y-0 before:right-full before:w-10 before:bg-linear-to-l before:from-background before:opacity-0 in-data-more:before:opacity-100"

/** What is still hidden past the right edge of the table: anything at all, and how many of the parts. */
function useHiddenToTheRight() {
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const [parts, setParts] = useState(0)
  // Before the first picture: the button above the table would appear a moment after it.
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const check = () => {
      setMore(box.scrollLeft + box.clientWidth < box.scrollWidth - 1)
      const menus = box.querySelector<HTMLElement>("thead th:last-child")
      const edge = box.getBoundingClientRect().right - (menus?.offsetWidth ?? 0)
      setParts(
        [...box.querySelectorAll("thead [data-part]")].filter(
          (part) => part.getBoundingClientRect().right > edge + 1
        ).length
      )
    }
    check()
    const sizes = new ResizeObserver(check)
    sizes.observe(box)
    if (box.firstElementChild) sizes.observe(box.firstElementChild)
    box.addEventListener("scroll", check, { passive: true })
    return () => {
      sizes.disconnect()
      box.removeEventListener("scroll", check)
    }
  }, [])
  return { ref, more, parts }
}

/**
 * A column that goes can take the focus with it: from its heading, or from the cell where the last song lost the part. The
 * keyboard goes on in the same row, in the column that has moved up. Answers with what notes where the focus was.
 */
function useFocusAfterColumn(columns: number) {
  const last = useRef<{ row: HTMLElement; column: number }>(null)
  const next = useCallback(() => {
    if (!last.current?.row.isConnected) return null
    const { row, column } = last.current
    const places = row.querySelectorAll<HTMLElement>("[data-part-cell] button")
    return (
      places[Math.min(column, places.length - 1)] ?? row.querySelector("button")
    )
  }, [])
  useFocusAfterRemoval(columns, next)
  return ({ target, currentTarget }: FocusEvent<HTMLElement>) => {
    // React sends the focus in a list that opens over a cell through here too.
    if (!currentTarget.contains(target)) return
    const cell = target.closest<HTMLElement>("[data-part-cell]")
    const row = cell?.closest("tr")
    last.current = row
      ? {
          row,
          column: [...row.querySelectorAll("[data-part-cell]")].indexOf(cell!),
        }
      : null
  }
}

/** The casting sheet: one row per song, one column per part, people filled in on the spot. */
export function LineupTable({
  view,
  columns: allColumns,
  onlyGaps,
  context,
}: {
  view: LineupView
  columns: string[]
  /** While filling empty places: only the parts somebody is missing on, so that none is out of sight. */
  onlyGaps: boolean
  context: LineupContext
}) {
  const t = useTexts("show")
  const words = t.lineup.columns
  const { ref, more, parts: hiddenParts } = useHiddenToTheRight()
  const columns = onlyGaps ? columnsWithGaps(view, allColumns) : allColumns
  const noteFocus = useFocusAfterColumn(columns.length)
  const songs = view.sections.flatMap((s) => s.songs)
  const parts = columns.map((name) => ({
    name,
    isPart: true,
    // What nobody plays needs no more room than its name.
    className: songs.some((song) => partFor(song, name).memberIds.length > 0)
      ? "min-w-28"
      : "min-w-20",
  }))
  const names: ColumnName[] = onlyGaps
    ? parts
    : [
        { name: t.music.key },
        ...parts,
        ...(context.isOver
          ? []
          : [{ name: words.ready, className: "whitespace-nowrap" }]),
        { name: t.music.length, className: "text-right" },
      ]
  return (
    <div className="relative">
      {hiddenParts > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="absolute -top-2 right-0 z-3 -mr-3 text-muted-foreground"
          onClick={() => {
            const box = ref.current
            if (!box) return
            box.focus({ preventScroll: true })
            box.scrollTo({
              left: box.scrollWidth,
              behavior: moves() ? "smooth" : "auto",
            })
          }}
        >
          {t.lineup.moreParts(hiddenParts)}
        </Button>
      )}
      <div
        ref={ref}
        data-more={more || undefined}
        tabIndex={-1}
        onFocus={noteFocus}
        // As wide as the pinned columns, for cells that come out from under them.
        className="relative scroll-ps-80 scroll-pe-16 overflow-x-auto pb-2 outline-none"
      >
        <table className="w-full border-separate border-spacing-0 text-sm">
          {/* Read out with every cell. What you see are the same names in each section's row, because these would scroll away. */}
          <thead>
            <tr>
              <th scope="col" className="min-w-80 p-0">
                <span className="sr-only">{words.song}</span>
              </th>
              {names.map(({ name, isPart, className }) => (
                <th
                  key={name}
                  scope="col"
                  data-part={isPart}
                  className={cn("p-0", className)}
                >
                  <span className="sr-only">{name}</span>
                </th>
              ))}
              <th scope="col" className="p-0">
                <span className="sr-only">
                  {context.canManage && words.actions}
                </span>
              </th>
            </tr>
          </thead>
          {view.sections.map((section, i) => (
            <tbody key={section.id} className="group/section">
              <SectionRow
                section={section}
                names={names}
                isFirst={i === 0}
                context={context}
              />
              <SortableContext
                items={section.songs.map((s) => s.id)}
                strategy={verticalListSortingStrategy}
                disabled={!context.canDrag}
              >
                {section.songs.map((song) => (
                  <Row
                    key={song.id}
                    song={song}
                    number={view.numbers[song.id]}
                    columns={columns}
                    onlyGaps={onlyGaps}
                    context={context}
                  />
                ))}
              </SortableContext>
              {section.songs.length === 0 && (
                <tr>
                  <td colSpan={names.length + 2}>
                    <EmptySection context={context} />
                  </td>
                </tr>
              )}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  )
}

function columnsWithGaps(view: LineupView, columns: string[]): string[] {
  const songs = view.sections.flatMap((s) => s.songs)
  const gaps = columns.filter((column) =>
    songs.some((song) => {
      const { present, memberIds } = partFor(song, column)
      return present && memberIds.length === 0
    })
  )
  // Songs that have no parts yet are missing in every column.
  return gaps.length > 0 ? gaps : columns
}

interface ColumnName {
  name: string
  isPart?: boolean
  className?: string
}

/**
 * What is read out over a cell stands in the <thead>, so the names in here are only for the eye. A part is a button too, to
 * remove it: for the keyboard and for screen readers the one in the first section, for the pointer every one of them.
 */
function SectionRow({
  section,
  names,
  isFirst,
  context,
}: {
  section: LineupViewSection
  names: ColumnName[]
  isFirst: boolean
  context: LineupContext
}) {
  const { setNodeRef } = useDroppable({
    id: sectionDropId(section.id),
    disabled: !context.canDrag,
  })
  const cell =
    "border-b pt-6 pb-2 text-left align-bottom font-medium text-muted-foreground"
  return (
    <tr>
      <th
        ref={setNodeRef}
        scope="rowgroup"
        className={cn(cell, PINNED, "z-2 max-w-80 font-normal text-foreground")}
      >
        {context.sectionHeader(section)}
      </th>
      {names.map(({ name, isPart, className }) =>
        isPart && context.removeColumn ? (
          <td
            key={name}
            aria-hidden={!isFirst || undefined}
            data-part-cell=""
            className={cn(
              cell,
              "px-1.5 pb-1",
              // Room for a finger under the button for more parts.
              isFirst && "pointer-coarse:pt-9",
              className
            )}
          >
            <PartHeading
              name={name}
              songs={context.songs}
              isOpened={context.addedParts.includes(name)}
              onlyPointer={!isFirst}
              onRemove={context.removeColumn}
            />
          </td>
        ) : (
          <td
            key={name}
            aria-hidden="true"
            className={cn(cell, "px-3", className)}
          >
            {name}
          </td>
        )
      )}
      <td
        className={cn(
          cell,
          PINNED_END,
          "text-foreground",
          context.canManage ? "ps-3" : "p-0"
        )}
      >
        {context.sectionMenu(section)}
      </td>
    </tr>
  )
}

function Row({
  song,
  number,
  columns,
  onlyGaps,
  context,
}: {
  song: SongDto
  number: number
  columns: string[]
  onlyGaps: boolean
  context: LineupContext
}) {
  const { common, lineup: words } = useTexts("show")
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
    attributes: { roleDescription: common.sortable },
  })
  const cameFrom = useCameFrom()
  const readiness = countReadiness(song)
  const cell = "border-b border-border/60 px-3 py-1.5"

  return (
    <tr
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("group/row", isDragging && "opacity-30")}
    >
      {/* Measured for dragging in place of the row, which is wider than the screen. */}
      <th
        ref={setNodeRef}
        scope="row"
        className={cn(cell, PINNED, "max-w-80 pl-0 text-left font-normal")}
      >
        <div className="flex items-center gap-3">
          <span className="w-5 shrink-0 text-right text-muted-foreground">
            {number}
          </span>
          <CoverThumb cover={song.cover} size="sm" />
          <div className="min-w-0 flex-1">
            <Link
              to={context.songPath(song.id)}
              state={cameFrom}
              className="line-clamp-2 text-base leading-snug font-semibold wrap-break-word underline-offset-4 hover:underline"
            >
              {song.title}
            </Link>
            {song.artist && (
              <p className="truncate text-muted-foreground">{song.artist}</p>
            )}
          </div>
          {context.canDrag && (
            <DragHandle
              ref={setActivatorNodeRef}
              song={song}
              {...attributes}
              {...listeners}
              className="opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 pointer-coarse:opacity-100"
            />
          )}
        </div>
      </th>
      {!onlyGaps && (
        <td className={cell}>
          <ToneShift
            from={song.tone}
            to={song.toneChange}
            className="whitespace-nowrap"
          />
        </td>
      )}
      {columns.map((column) => (
        <td key={column} data-part-cell="" className={cn(cell, "px-1.5")}>
          <PartCell song={song} column={column} context={context} />
        </td>
      ))}
      {!onlyGaps && (
        <>
          {!context.isOver && (
            <td className={cn(cell, "whitespace-nowrap text-muted-foreground")}>
              {readiness.total > 0 &&
                words.readyCell({
                  ready: readiness.ready,
                  people: readiness.total,
                })}
            </td>
          )}
          <td className={cn(cell, "text-right text-muted-foreground")}>
            {song.durationSec !== null && formatLength(song.durationSec)}
          </td>
        </>
      )}
      <td className={cn(cell, PINNED_END, context.canManage ? "pr-0" : "px-0")}>
        {context.rowMenu(song)}
      </td>
    </tr>
  )
}

/** People on one part. Show admins press it to change them; an empty cell offers to add the part. */
function PartCell({
  song,
  column,
  context,
}: {
  song: SongDto
  column: string
  context: LineupContext
}) {
  const t = useTexts("show")
  const { present, parts, memberIds } = partFor(song, column)
  const people = memberIds.map((id) =>
    id === context.meId ? t.lineup.me : memberName(t, context.members, id)
  )
  const names = memberIds.map((id, i) => (
    <span
      key={id}
      className={cn(id === context.meId && "font-semibold text-ink-text")}
    >
      {people[i]}
      {i < memberIds.length - 1 && ", "}
    </span>
  ))

  if (!context.canManage || context.isOver)
    return <span className="block px-1.5">{names}</span>
  return (
    <CastPicker
      song={song}
      trigger={
        <button
          type="button"
          // Starts with what the cell shows, for people who say what they see.
          aria-label={t.lineup.cell({
            names: people,
            hasPart: present,
            part: column,
            song: song.title,
          })}
          onFocus={comeIntoView}
          className="flex min-h-9 w-full items-center rounded-md px-1.5 py-1 text-left hover:bg-muted aria-expanded:bg-muted"
        />
      }
      // The song may write it in another way than the column.
      part={parts[0] ?? column}
      sameParts={parts}
      members={context.members}
      songs={context.songs}
      meId={context.meId}
    >
      {memberIds.length > 0 ? (
        <span>{names}</span>
      ) : present ? (
        <span className="font-medium text-warning-text">
          {t.music.needsSomeone}
        </span>
      ) : (
        <Plus
          className={cn(
            "size-4 text-muted-foreground opacity-0 group-hover/row:opacity-60 in-focus-visible:opacity-100 pointer-coarse:opacity-60",
            context.addedParts.includes(column) && "opacity-60"
          )}
          aria-hidden="true"
        />
      )}
    </CastPicker>
  )
}
