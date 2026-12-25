import {
  closestCenter,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DndContextProps,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core"
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable"
import { useState } from "react"

import type { SongDto } from "@/contracts/api"
import type { LineupView } from "@/pages/show/lineup/lineup-view"
import type { MoveTarget } from "@/pages/show/lineup/use-lineup-actions"
import { useTexts } from "@/texts"

/** Droppable id of a section's heading, so songs can be dropped into an empty section. */
export const sectionDropId = (sectionId: string) => `section:${sectionId}`

interface Place {
  sectionIndex: number
  index: number
}

/** Where an id (a song, or a section heading) sits. A heading counts as the first place of its section. */
export function placeOf(view: LineupView, id: UniqueIdentifier): Place | null {
  for (const [sectionIndex, section] of view.sections.entries()) {
    if (sectionDropId(section.id) === id) return { sectionIndex, index: 0 }
    const index = section.songs.findIndex((s) => s.id === id)
    if (index !== -1) return { sectionIndex, index }
  }
  return null
}

/** Moves a song within the view, without touching numbers or times (they update after the drop). */
export function moveInView(
  view: LineupView,
  from: Place,
  to: Place
): LineupView {
  const lists = view.sections.map((s) => [...s.songs])
  const [song] = lists[from.sectionIndex].splice(from.index, 1)
  lists[to.sectionIndex].splice(to.index, 0, song)
  return {
    ...view,
    sections: view.sections.map((s, i) => ({ ...s, songs: lists[i] })),
  }
}

/** Longer than the saved order takes to replace the draft on screen. */
const NEW_ORDER_MS = 100

/** Crossing into another section builds the row anew, and the keyboard's focus goes with the old one. */
function refocusHandle(songId: UniqueIdentifier) {
  if (document.activeElement !== document.body) return
  document
    .querySelector<HTMLElement>(
      `[data-handle-for="${CSS.escape(String(songId))}"]`
    )
    ?.focus()
}

/**
 * Drag songs within and between sections with mouse, touch or keyboard. While a drag is on, the order on
 * screen is a draft: changes from other people wait until the drop.
 */
export function useLineupDrag(
  live: LineupView,
  onDrop: (song: SongDto, target: MoveTarget) => void
) {
  const { drag } = useTexts("show").lineup
  const [draft, setDraft] = useState<LineupView | null>(null)
  const [active, setActive] = useState<SongDto | null>(null)
  /**
   * The order that was just dropped, until the saved one says the same. The saved order reaches the page a moment after
   * the drop: between the two every row would stand at its old place.
   */
  const [dropped, setDropped] = useState<{
    view: LineupView
    over: LineupView
  } | null>(null)
  const view = draft ?? (dropped?.over === live ? dropped.view : live)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 80, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const titleOf = (id: UniqueIdentifier) =>
    view.sections.flatMap((s) => s.songs).find((s) => s.id === id)?.title ??
    drag.someSong
  /** For the texts: the song, and what it is over. */
  const spot = (song: UniqueIdentifier, over: UniqueIdentifier) => {
    const place = placeOf(view, over)
    return {
      song: titleOf(song),
      place: place && {
        number: place.index + 1,
        section: view.sections[place.sectionIndex].name,
      },
    }
  }
  const end = ({
    active: dragged,
    activatorEvent,
  }: Pick<DragEndEvent, "active" | "activatorEvent">) => {
    setDraft(null)
    setActive(null)
    if (activatorEvent instanceof KeyboardEvent)
      window.setTimeout(() => refocusHandle(dragged.id), NEW_ORDER_MS)
  }

  const context: DndContextProps = {
    sensors,
    collisionDetection: closestCenter,
    onDragStart: ({ active: dragged }) => {
      const place = placeOf(live, dragged.id)
      if (!place) return
      setActive(live.sections[place.sectionIndex].songs[place.index])
      setDraft(live)
    },
    // Within a section the sortable list shifts rows by itself; only a change of section moves the row.
    onDragOver: ({ active: dragged, over }) => {
      const from = placeOf(view, dragged.id)
      const to = over && placeOf(view, over.id)
      if (!from || !to || from.sectionIndex === to.sectionIndex) return
      const draggedRect = dragged.rect.current.translated
      const isBelow =
        !!draggedRect && draggedRect.top > over.rect.top + over.rect.height / 2
      const onHeading =
        over.id === sectionDropId(view.sections[to.sectionIndex].id)
      setDraft(
        moveInView(view, from, {
          ...to,
          index: to.index + (isBelow && !onHeading ? 1 : 0),
        })
      )
    },
    onDragEnd: (event) => {
      const { active: dragged, over } = event
      const from = placeOf(view, dragged.id)
      const to = over && placeOf(view, over.id)
      if (active && from && to) {
        const songs = view.sections[from.sectionIndex].songs
        const index =
          from.sectionIndex === to.sectionIndex
            ? arrayMove(songs, from.index, to.index).indexOf(songs[from.index])
            : from.index
        setDropped({
          view: moveInView(view, from, { ...from, index }),
          over: live,
        })
        // Nothing has changed after all, or it was refused at once.
        window.setTimeout(() => setDropped(null), NEW_ORDER_MS)
        onDrop(active, {
          sectionId: view.sections[from.sectionIndex].id,
          index,
        })
      }
      end(event)
    },
    onDragCancel: end,
    accessibility: {
      screenReaderInstructions: {
        draggable: drag.howTo,
      },
      announcements: {
        onDragStart: ({ active: a }) => drag.picked(spot(a.id, a.id)),
        onDragOver: ({ active: a, over }) =>
          over ? drag.over(spot(a.id, over.id)) : undefined,
        // The page announces the result of a move itself, the same for drag and menu.
        onDragEnd: () => undefined,
        onDragCancel: ({ active: a }) =>
          drag.cancelled({ song: titleOf(a.id) }),
      },
    },
  }

  return { view, active, context }
}
