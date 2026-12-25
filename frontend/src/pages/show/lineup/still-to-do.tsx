import { X } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router-dom"

import { CopyButton } from "@/components/shared/copy-button"
import { Button } from "@/components/ui/button"
import { useIsMobile } from "@/hooks/use-mobile"
import { BY_TAB } from "@/hooks/use-view-params"
import { chatLinks } from "@/lib/chat-links"
import { buildAvailabilityReminder } from "@/lib/chat-messages"
import { canWait } from "@/lib/needs"
import { cn } from "@/lib/utils"
import type { Todo } from "@/pages/show/lineup/todos"
import { useTexts } from "@/texts"

interface StillToDoProps {
  sid: string
  showName: string
  todos: Todo[]
  picked: Todo | undefined
  /** The item with the page's main button. */
  lead: Todo | undefined
  onPick: (key: string | null) => void
  /** Goes through the songs that need people. */
  onCast: () => void
}

/** Show admins: what is still missing. Picking an item narrows the lineup to the songs it is about. */
export function StillToDo(props: StillToDoProps) {
  const words = useTexts("show").lineup.todo
  const isMobile = useIsMobile()
  if (props.todos.length === 0) return null
  return (
    <section
      aria-label={words.title}
      className="rounded-xl bg-muted p-3 md:p-4"
    >
      {isMobile ? <Rows {...props} /> : <Chips {...props} />}
    </section>
  )
}

function Chips({ todos, picked, onPick, ...rest }: StillToDoProps) {
  const words = useTexts("show").lineup.todo
  return (
    <>
      <div className="-m-1 flex flex-wrap gap-2 p-1">
        <h2 className="shrink-0 self-center pr-1 pl-1 font-semibold">
          {words.title}
        </h2>
        {todos.map((todo) => (
          <button
            key={todo.key}
            type="button"
            aria-pressed={picked?.key === todo.key}
            onClick={() => onPick(picked?.key === todo.key ? null : todo.key)}
            className={cn(
              "min-h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-(--duration-fast) pointer-coarse:min-h-11",
              picked?.key === todo.key
                ? "border-foreground bg-foreground text-background"
                : "border-foreground/20 bg-background hover:border-foreground/50"
            )}
          >
            {todo.title}
          </button>
        ))}
      </div>
      {picked && (
        <div
          className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1"
          role="status"
        >
          <p className="min-w-0 flex-1 basis-64 text-pretty">{picked.why}</p>
          <TodoAction todo={picked} {...rest} />
          <CloseButton todo={picked} onPick={onPick} />
        </div>
      )}
    </>
  )
}

/** Phones: a strip of chips would hide all but the first item. */
const ROWS = 2

function Rows({ todos, picked, lead, onPick, ...rest }: StillToDoProps) {
  const words = useTexts("show").lineup.todo
  const [all, setAll] = useState(false)
  // The songs of a picked item are right below: everything else gives way to them.
  if (picked)
    return (
      <div className="px-1" role="status">
        <p className="font-semibold text-pretty">{picked.title}</p>
        <p className="text-sm text-pretty">{picked.why}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <TodoAction todo={picked} {...rest} />
          <CloseButton todo={picked} onPick={onPick} />
        </div>
      </div>
    )

  const due = todos.filter((todo) => !canWait(todo)).length
  const few = Math.min(Math.max(due, 1), ROWS)
  // A button for a single one would take as much room as the item.
  const canFold = todos.length > few + 1
  const shown = all || !canFold ? todos : todos.slice(0, few)
  return (
    <>
      <h2 className="px-1 font-semibold">{words.title}</h2>
      <ul className="divide-y divide-foreground/10">
        {shown.map((todo) => (
          <li
            key={todo.key}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1"
          >
            <button
              type="button"
              onClick={() => onPick(todo.key)}
              className="min-h-11 min-w-0 flex-1 basis-32 rounded-lg px-1 text-left text-sm font-medium underline decoration-foreground/30 underline-offset-4"
            >
              {todo.title}
            </button>
            {todo.action ? (
              <TodoAction
                todo={todo}
                variant={todo === lead ? "default" : "outline"}
                {...rest}
              />
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onPick(todo.key)}
              >
                {words.showSongs}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canFold && (
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="-mb-1 px-1"
        >
          {all ? words.fewer : words.more(todos.length - few)}
        </Button>
      )}
    </>
  )
}

function CloseButton({
  todo,
  onPick,
}: {
  todo: Todo
  onPick: StillToDoProps["onPick"]
}) {
  const t = useTexts("show")
  return (
    <Button size="sm" variant="ghost" onClick={() => onPick(null)}>
      <X data-icon="inline-start" aria-hidden="true" />
      {todo.songIds.length > 0 ? t.lineup.todo.showAll : t.common.close}
    </Button>
  )
}

function TodoAction({
  todo: { action, songIds },
  sid,
  showName,
  onCast,
  variant = "default",
}: Pick<StillToDoProps, "sid" | "showName" | "onCast"> & {
  todo: Todo
  variant?: "default" | "outline"
}) {
  const t = useTexts("show")
  switch (action?.kind) {
    case "cast":
      return (
        <Button size="sm" variant={variant} onClick={onCast}>
          {t.common.chooseWhoPlays}
        </Button>
      )
    case "rehearse":
      return (
        <Button
          size="sm"
          variant={variant}
          nativeButton={false}
          render={
            <Link
              to={`/app/shows/${sid}/rehearsals/new?songs=${songIds.join(",")}`}
            />
          }
        >
          {t.needs.rehearse.action}
        </Button>
      )
    case "remind":
      return (
        <div className="flex flex-wrap gap-2">
          <CopyButton
            what={t.shared.send.reminder}
            text={buildAvailabilityReminder(t, {
              names: action.names,
              shows: [showName],
              link: chatLinks.freeTime(),
            })}
            variant={variant}
          />
          <Button
            size="sm"
            variant="ghost"
            nativeButton={false}
            render={<Link to={`/app/shows/${sid}/people?only=free`} />}
          >
            {t.lineup.todo.seeWho}
          </Button>
        </div>
      )
    case "gear":
      return (
        <Button
          size="sm"
          variant={variant}
          nativeButton={false}
          render={
            <Link
              to={`/app/shows/${sid}/lineup/gear`}
              state={BY_TAB}
              preventScrollReset
            />
          }
        >
          {action.label}
        </Button>
      )
    case undefined:
      return null
  }
}
