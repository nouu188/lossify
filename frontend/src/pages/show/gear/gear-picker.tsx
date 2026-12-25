import { useState, type ReactElement, type RefObject } from "react"

import { MemberAvatar } from "@/components/shared/member-avatar"
import { SEARCH_FROM } from "@/components/shared/search-field"
import { SteadyBox } from "@/components/shared/steady-box"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import type { GearThingDto } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { byName, normalizeText } from "@/contracts/logic"
import { mergePeople } from "@/lib/merge-people"
import { isSecondClick } from "@/lib/second-click"
import type { GearTools } from "@/pages/show/gear/gear-tools"
import { useTexts } from "@/texts"

/**
 * Everybody in the show, to choose who brings a thing: who does already, then those the row offers, then by name. While
 * nobody brings it, a tap on a name is the final choice, and who has refused stands at the end. Otherwise ticks, saved
 * together when the list closes. Whoever has refused goes as soon as somebody new is chosen.
 */
export function GearPicker({
  trigger,
  from,
  thing,
  ranked,
  tools: { members, carried, meId, choose },
  onChoose,
}: {
  /** The button that opens it. */
  trigger?: ReactElement
  /** Instead of a trigger: open from the start, beside this button. */
  from?: { button: RefObject<HTMLElement | null>; onClosed: () => void }
  thing: GearThingDto
  /** Who plays it, or can. */
  ranked: string[]
  tools: GearTools
  /** Called just before a choice is saved. */
  onChoose?: () => void
}) {
  const t = useTexts("show")
  const words = t.gear
  const value = thing.bringers.map((b) => b.memberId)
  const refused = (id: string) =>
    thing.bringers.some((b) => b.memberId === id && b.answer === "no")

  const inOrder = () => {
    const takesOne = value.every(refused)
    const place = (id: string) =>
      value.includes(id)
        ? takesOne
          ? members.length
          : -1
        : ranked.includes(id)
          ? ranked.indexOf(id)
          : ranked.length
    return {
      ids: members
        .toSorted(
          (a, b) => place(a.memberId) - place(b.memberId) || byName(a, b)
        )
        .map((m) => m.memberId),
      takesOne,
    }
  }
  const [open, setOpen] = useState(from !== undefined)
  const [query, setQuery] = useState("")
  // Sorted when the list opens, so rows do not jump while somebody is ticking them.
  const [opened, setOpened] = useState(inOrder)
  // Somebody else can choose meanwhile. Only this person's ticks go on top of that.
  const [ticks, setTicks] = useState({ before: value, after: value })
  const chosen = mergePeople(ticks.before, ticks.after, value)
  const isFull = chosen.length >= LIMITS.peoplePerThing

  const finish = (ids: string[]) => {
    onChoose?.()
    choose(thing.name, ids)
  }
  const changeOpen = (next: boolean, reason?: string) => {
    setOpen(next)
    if (next) {
      setQuery("")
      setOpened(inOrder())
      setTicks({ before: value, after: value })
      return
    }
    // Escape: as if nothing had been ticked.
    if (reason === "escape-key") return
    const added = chosen.some((id) => !value.includes(id))
    if (added || chosen.length !== value.length)
      finish(added ? chosen.filter((id) => !refused(id)) : chosen)
  }
  const putThere = (id: string) => {
    setOpen(false)
    finish([id])
  }
  const toggle = (id: string, on: boolean) =>
    setTicks({
      before: value,
      after: on ? [...chosen, id] : chosen.filter((other) => other !== id),
    })

  const shown = opened.ids.flatMap((id) => {
    const person = members.find((m) => m.memberId === id)
    return person && normalizeText(person.name).includes(normalizeText(query))
      ? [person]
      : []
  })
  const detailOf = (id: string) => {
    const things = carried.get(id) ?? 0
    return refused(id)
      ? words.says.no
      : things > 0
        ? words.carries(things)
        : null
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next, { reason }) => changeOpen(next, reason)}
      onOpenChangeComplete={(isStillOpen) => !isStillOpen && from?.onClosed()}
    >
      {trigger && <PopoverTrigger render={trigger} />}
      <PopoverContent
        align={from ? "end" : "start"}
        anchor={from?.button}
        finalFocus={from?.button}
        className="w-80 p-2"
      >
        <PopoverTitle className="px-2 pt-1 font-semibold">
          {words.whoBrings({ thing: thing.name })}
        </PopoverTitle>
        {opened.ids.length >= SEARCH_FROM && (
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return
              event.preventDefault()
              const first = shown.find((p) => !refused(p.memberId))
              // Type a few letters, Enter, the next name. Enter once more and it is done.
              if (query.trim() === "") changeOpen(false)
              else if (first && opened.takesOne) putThere(first.memberId)
              else if (first) {
                if (!chosen.includes(first.memberId) && !isFull)
                  toggle(first.memberId, true)
                setQuery("")
              }
            }}
            placeholder={t.song.cast.search}
            aria-label={t.song.cast.search}
            autoComplete="off"
            // With little room the list gives way, not the field.
            className="shrink-0"
          />
        )}
        <SteadyBox isHeld={query !== ""} className="max-h-78 min-h-36">
          <ul>
            {shown.map(({ memberId: id, name, avatarUrl }) => {
              const detail = detailOf(id)
              const label = (
                <>
                  <MemberAvatar name={name} avatarUrl={avatarUrl} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {name}
                      {id === meId && ` ${t.common.you}`}
                    </span>
                    {detail && (
                      <span className="block text-xs text-muted-foreground">
                        {detail}
                      </span>
                    )}
                  </span>
                </>
              )
              const isChosen = chosen.includes(id)
              return (
                <li key={id}>
                  {opened.takesOne ? (
                    <button
                      type="button"
                      // They have said it themselves, or somebody wrote it down for them: that is changed in the row.
                      disabled={refused(id)}
                      className={ROW}
                      onClick={(event) => {
                        if (!isSecondClick(event)) putThere(id)
                      }}
                    >
                      {label}
                    </button>
                  ) : (
                    <label className={ROW}>
                      {label}
                      <Checkbox
                        checked={isChosen}
                        disabled={isFull && !isChosen}
                        onCheckedChange={(on: boolean) => toggle(id, on)}
                      />
                    </label>
                  )}
                </li>
              )
            })}
          </ul>
          {shown.length === 0 && (
            <p className="px-2 text-pretty text-muted-foreground">
              {words.nobodyFound}
            </p>
          )}
        </SteadyBox>
        {isFull && !opened.takesOne && (
          <p className="px-2 text-xs text-muted-foreground">
            {t.problems["gear/max-people"]({ max: LIMITS.peoplePerThing })}
          </p>
        )}
        {opened.takesOne ? (
          <Button
            variant="ghost"
            onClick={(event) => {
              if (!isSecondClick(event))
                setOpened({ ...opened, takesOne: false })
            }}
          >
            {t.song.cast.several}
          </Button>
        ) : (
          <Button
            onClick={(event) => {
              // "Choose several" was here a moment ago.
              if (!isSecondClick(event)) changeOpen(false)
            }}
          >
            {t.common.done}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}

const ROW =
  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left not-disabled:hover:bg-muted disabled:cursor-default"
