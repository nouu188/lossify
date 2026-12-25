import { Check, UserRoundPen } from "lucide-react"
import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react"

import { GearAnswer } from "@/components/shared/gear-answer"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { Button } from "@/components/ui/button"
import type { GearThingDto, SongPart } from "@/contracts/api"
import { useAnswerGear } from "@/hooks/use-answer-gear"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { isSecondClick } from "@/lib/second-click"
import { arrive, leave, type Leaving } from "@/lib/slide-into-place"
import { GearMenu } from "@/pages/show/gear/gear-menu"
import { useSteadyNames } from "@/pages/show/gear/gear-order"
import { offered, rankBringers } from "@/pages/show/gear/gear-people"
import { GearPicker } from "@/pages/show/gear/gear-picker"
import type { GearTools } from "@/pages/show/gear/gear-tools"
import { PersonAnswer } from "@/pages/show/gear/person-answer"
import { focusNextPlace } from "@/pages/song/focus-next-place"
import { useTexts } from "@/texts"

/**
 * One thing of the list while the show is planned, and after it is over. For admins an open one has the people who could
 * bring it, one tap away; the name then moves into the row and the keyboard goes on to the next open one.
 */
export function GearLine({
  thing,
  songs,
  tools,
}: {
  thing: GearThingDto
  /** Of the setlist. */
  songs: { parts: SongPart[] }[]
  tools: GearTools
}) {
  const t = useTexts("show")
  const words = t.gear
  const { meId, canManage, isMember, isOver, members, carried, nameOf } = tools
  const answer = useAnswerGear(tools.space)

  const mine = thing.bringers.find((b) => b.memberId === meId)
  const staying = thing.bringers.filter((b) => b.answer !== "no")
  const isOpen = thing.isOpen && !isOver
  const isChoosing = isOpen && canManage
  const asksMe = isMember && !isOver && !thing.isHere && mine !== undefined
  const canTake = isMember && !isOver && isOpen && !canManage && !mine
  // Admins see their own answer as an answer, not as one name more among the others. Afterwards only who brought it.
  const others = isOver
    ? staying
    : thing.bringers.filter((b) => !(asksMe && b === mine))
  const ranked = useSteadyNames(
    rankBringers(thing, { members, songs, carried })
  )
  const people = offered(ranked)

  const line = useRef<HTMLLIElement>(null)
  // Somebody else was faster, so the question has gone with its button.
  useFocusAfterRemoval(asksMe || canTake ? 1 : 0, line)
  const pills = useRef<HTMLDivElement>(null)
  /** Set from the moment something is chosen here until the row shows it. */
  const choice = useRef<{ pill?: { id: string; leaving: Leaving | null } }>(
    null
  )
  const chooseHere = (id: string, event: MouseEvent<HTMLElement>) => {
    if (isSecondClick(event) || !line.current || !pills.current) return
    choice.current = {
      pill: {
        id,
        leaving: leave(line.current, event.currentTarget, pills.current),
      },
    }
    tools.choose(thing.name, [...staying.map((b) => b.memberId), id])
  }
  useLayoutEffect(() => {
    if (isChoosing || !choice.current || !line.current) return
    const { pill } = choice.current
    choice.current = null
    const name =
      pill && line.current.querySelector(`[data-person="${pill.id}"]`)
    if (name && pill.leaving) arrive(line.current, name, pill.leaving)
    focusNextPlace(line.current)
  }, [isChoosing])

  const picker = (
    label: ReactNode,
    trigger: "outline" | "ghost",
    className?: string
  ) => (
    <GearPicker
      thing={thing}
      ranked={ranked}
      tools={tools}
      trigger={
        <Button variant={trigger} className={className}>
          {label}
        </Button>
      }
      onChoose={() => {
        choice.current = {}
      }}
    />
  )
  const notNeeded =
    !thing.setlist && !thing.isAdded && !isOver
      ? words.notNeeded({ thing: thing.name })
      : null
  const missing = !isOpen
    ? null
    : staying.length > 0
      ? words.oneMore
      : words.nobody
  const facts = [
    !isOver && thing.setlist && words.used(thing.setlist),
    notNeeded,
    isOpen && thing.wasAt && words.wasAt({ place: thing.wasAt }),
  ].filter(Boolean)
  const needsMore =
    (thing.setlist?.together?.players ?? 0) > thing.bringers.length

  return (
    <li
      ref={line}
      tabIndex={-1}
      className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-3 py-4 outline-none @xl/gear:grid-cols-[minmax(0,17rem)_minmax(0,1fr)_auto] @xl/gear:gap-x-8"
    >
      <div className="min-w-0 @xl/gear:py-1.5">
        <h3 className="font-semibold wrap-anywhere">{thing.name}</h3>
        {(missing || facts.length > 0) && (
          <p className="text-sm text-pretty wrap-anywhere text-muted-foreground">
            {missing && (
              <span className="font-medium text-warning-text">{missing}</span>
            )}{" "}
            {facts.join(" ")}
          </p>
        )}
        {thing.note && (
          <p className="text-sm text-pretty wrap-anywhere">{thing.note}</p>
        )}
      </div>

      <div className="col-span-full grid min-w-0 content-start justify-items-start gap-2 empty:hidden @xl/gear:col-span-1">
        {thing.atVenue && <Settled>{words.atVenue}</Settled>}
        {thing.isHere && (!isOver || others.length === 0) && (
          <Settled>
            <Check className="size-5 shrink-0" aria-hidden="true" />
            {words.isHere}
          </Settled>
        )}
        {others.length > 0 && (
          <ul className="flex max-w-full flex-wrap gap-2 gap-x-4 has-data-[slot=button]:gap-x-2">
            {others.map((bringer) => (
              <li
                key={bringer.memberId}
                data-person={bringer.memberId}
                className="max-w-full"
              >
                {canManage && !isOver && !thing.isHere ? (
                  <PersonAnswer thing={thing} bringer={bringer} tools={tools} />
                ) : (
                  <span className="flex min-h-8 min-w-0 items-center gap-2.5 @xl/gear:min-h-10">
                    <MemberAvatar
                      name={nameOf(bringer.memberId)}
                      avatarUrl={
                        members.find((m) => m.memberId === bringer.memberId)
                          ?.avatarUrl
                      }
                      size="sm"
                    />
                    <span className="min-w-0 font-medium wrap-anywhere">
                      {nameOf(bringer.memberId)}
                    </span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {isOver && !thing.atVenue && !thing.isHere && others.length === 0 && (
          <Settled>
            <span className="font-normal text-muted-foreground">
              {words.nobodyDid}
            </span>
          </Settled>
        )}
        {(asksMe || canTake) && (
          <div data-person={asksMe ? meId : undefined} className="max-w-full">
            <GearAnswer
              thing={thing.name}
              mine={
                mine?.answer
                  ? { answer: mine.answer, setBy: mine.setBy ?? null }
                  : null
              }
              isTaking={canTake}
              onAnswer={(said) => void answer(thing.name, said, canTake)}
              className="min-h-10"
            />
          </div>
        )}
        {isChoosing && (
          <div
            ref={pills}
            data-place=""
            role="group"
            aria-label={words.choose({ thing: thing.name })}
            className="flex max-w-full flex-wrap gap-2 [&>:nth-last-child(2)]:mr-1.5"
          >
            {people.map((id) => {
              const person = members.find((m) => m.memberId === id)
              if (!person) return null
              const { name, avatarUrl } = person
              const carries = carried.get(id) ?? 0
              return (
                <Button
                  key={id}
                  variant="outline"
                  aria-label={words.person({ name, carries })}
                  onClick={(event) => chooseHere(id, event)}
                  className="h-auto min-h-10 max-w-full py-1 pl-2 text-left whitespace-normal has-data-[slot=avatar]:pl-2"
                >
                  <MemberAvatar name={name} avatarUrl={avatarUrl} size="sm" />
                  <span className="min-w-0 wrap-anywhere">
                    {name}
                    {id === meId && ` ${t.common.you}`}{" "}
                    {carries > 0 && (
                      <span className="font-normal text-muted-foreground">
                        {words.carries(carries)}
                      </span>
                    )}
                  </span>
                </Button>
              )
            })}
            {people.length === 0 && picker(words.someone, "outline")}
            {/* They stay together, and begin where the names do when they have a line of their own. */}
            <div className="-ml-2 flex max-w-full flex-wrap gap-x-2">
              {people.length > 0 && picker(words.someoneElse, "ghost", "px-2")}
              <Button
                variant="ghost"
                className="px-2"
                onClick={(event) => {
                  if (isSecondClick(event)) return
                  choice.current = {}
                  tools.actions.setAtVenue(thing, true)
                }}
              >
                {words.atVenue}
              </Button>
            </div>
          </div>
        )}
        {canManage &&
          !isOver &&
          !isOpen &&
          !thing.isHere &&
          thing.bringers.length > 0 &&
          (notNeeded ? (
            <Button
              variant="ghost"
              className="-ml-4"
              onClick={() => tools.actions.remove(thing)}
            >
              {words.remove}
            </Button>
          ) : (
            needsMore && (
              <span className="-ml-4">{picker(words.another, "ghost")}</span>
            )
          ))}
      </div>

      {canManage && (
        <div className="col-start-2 row-start-1 -mr-2 flex items-start @xl/gear:col-start-3 @xl/gear:py-1">
          {!isOpen && (
            <GearPicker
              thing={thing}
              ranked={ranked}
              tools={tools}
              trigger={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={words.changePeopleOf({ thing: thing.name })}
                >
                  <UserRoundPen aria-hidden="true" />
                </Button>
              }
            />
          )}
          <GearMenu thing={thing} tools={tools} />
        </div>
      )}
    </li>
  )
}

const Settled = ({ children }: { children: ReactNode }) => (
  <p className="flex min-h-8 items-center gap-2 font-medium @xl/gear:min-h-10">
    {children}
  </p>
)
