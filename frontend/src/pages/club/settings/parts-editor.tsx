import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { useRef, useState } from "react"

import { useListMembersQuery } from "@/app/api/endpoints/workspace"
import { FieldError } from "@/components/states/field-error"
import { LiveRegion } from "@/components/states/live-region"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { notify } from "@/lib/notify"
import { PartNames } from "@/pages/club/settings/part-names"
import { PartRow } from "@/pages/club/settings/part-row"
import {
  movePart,
  partNameProblem,
  playersOf,
} from "@/pages/club/settings/parts-list"
import { useClubParts } from "@/pages/club/settings/use-club-parts"
import { useTexts } from "@/texts"

/** The club's words for instruments and voices. Every change saves by itself. */
export function PartsEditor({ wid, saved }: { wid: string; saved: string[] }) {
  const texts = useTexts("club")
  const { parts: t } = texts.settings
  const { parts, change, whenSaved } = useClubParts(wid, saved)
  const { data: members } = useListMembersQuery(wid)
  const [name, setName] = useState("")
  /** Until the name is changed. */
  const [refused, setRefused] = useState(false)
  const [announcement, setAnnouncement] = useState("")
  const list = useRef<HTMLUListElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 80, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const problem = refused ? partNameProblem(texts, name, parts) : null

  /** Removing or renaming takes the focused control away; go on from that place in the list. */
  const focusRow = (index: number) =>
    requestAnimationFrame(() =>
      list.current
        ?.querySelectorAll<HTMLElement>("[aria-haspopup=menu]")
        .item(index)
        ?.focus()
    )

  const add = () => {
    if (partNameProblem(texts, name, parts)) return setRefused(true)
    change((now) => [...now, name.trim()])
    setAnnouncement(t.added({ part: name.trim() }))
    setName("")
  }

  const move = (part: string, to: number) => {
    change((now) => movePart(now, now.indexOf(part), to))
    setAnnouncement(t.moved({ part, place: to + 1, all: parts.length }))
  }

  const remove = (part: string) => {
    const index = parts.indexOf(part)
    change((now) => now.filter((p) => p !== part))
    notify.undo(t.removed({ part }), () =>
      change((now) =>
        now.includes(part) ? now : now.toSpliced(index, 0, part)
      )
    )
    focusRow(Math.min(index, parts.length - 2))
  }

  return (
    <section>
      <h2
        ref={heading}
        tabIndex={-1}
        className="font-poster text-section outline-none"
      >
        {t.title}
      </h2>
      <p className="mt-1 text-pretty text-muted-foreground">{t.text}</p>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={({ active, over }) =>
          over &&
          over.id !== active.id &&
          move(String(active.id), parts.indexOf(String(over.id)))
        }
        accessibility={{
          screenReaderInstructions: { draggable: t.howToDrag },
          announcements: {
            onDragStart: ({ active }) =>
              t.pickedUp({ part: String(active.id) }),
            onDragOver: ({ active, over }) =>
              over
                ? t.over({
                    part: String(active.id),
                    place: parts.indexOf(String(over.id)) + 1,
                  })
                : undefined,
            onDragEnd: () => undefined,
            onDragCancel: ({ active }) =>
              t.putBack({ part: String(active.id) }),
          },
        }}
      >
        <SortableContext items={parts} strategy={verticalListSortingStrategy}>
          <ul ref={list} className="mt-3 divide-y divide-border/60">
            {parts.map((part, index) => (
              <PartRow
                key={part}
                part={part}
                players={members && playersOf(part, members)}
                isFirst={index === 0}
                isLast={index === parts.length - 1}
                problemWith={(next) =>
                  partNameProblem(texts, next, parts, part)
                }
                onRename={(next) => {
                  if (next !== part)
                    change((now) => now.map((p) => (p === part ? next : p)))
                  focusRow(index)
                }}
                onMove={(by) => move(part, index + by)}
                onRemove={() => remove(part)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <LiveRegion message={announcement} />
      <form
        className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-1.5"
        onSubmit={(event) => {
          event.preventDefault()
          add()
        }}
      >
        <div className="flex flex-wrap gap-2">
          <Input
            className="w-auto min-w-[min(10rem,100%)] flex-1"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setRefused(false)
            }}
            placeholder={t.examples}
            aria-label={t.new}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? "new-part-error" : undefined}
            autoComplete="off"
          />
          <Button type="submit" variant="outline">
            {t.add}
          </Button>
        </div>
        <FieldError id="new-part-error" message={problem ?? undefined} />
      </form>
      <PartNames wid={wid} whenSaved={whenSaved} heading={heading} />
    </section>
  )
}
