import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { CopyButton } from "@/components/shared/copy-button"
import { MemberAvatar } from "@/components/shared/member-avatar"
import { TimeSelect } from "@/components/shared/time-select"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type {
  RehearsalDto,
  RehearsalReply,
  SpaceMemberDto,
} from "@/contracts/api"
import type { Interval } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useGlide } from "@/hooks/use-glide"
import { useLeave } from "@/hooks/use-leave"
import { ANSWER_ICONS, ANSWER_KINDS } from "@/lib/answer-words"
import { chatLinks } from "@/lib/chat-links"
import { buildAnswerReminder } from "@/lib/chat-messages"
import { freeTimeSaid } from "@/lib/free-time"
import { compareNames, memberName } from "@/lib/names"
import { cn } from "@/lib/utils"
import {
  answerDetail,
  arrivalTimes,
  groupAnswers,
  saysWhy,
  toRemind,
  type Answer,
  type AnswerKind,
} from "@/pages/show/rehearsals/answers"
import { namesOf } from "@/pages/show/rehearsals/rehearsal-model"
import { useSetAnswer } from "@/pages/show/rehearsals/use-set-answer"
import { useTexts } from "@/texts"

/** Who to chase first, who to replace, who to wait for, and then everyone else. */
const GROUPS: AnswerKind[] = ["none", "no", "late", "yes"]

/**
 * For show admins: everyone called, by what they answered. Until the rehearsal is over every name is a button to write
 * down an answer that somebody gave by voice.
 */
export function AnswerGroups({
  rehearsal: r,
  memberById,
  notFree,
  slotsByMember,
  showName,
  now,
  isOver,
  className,
}: {
  rehearsal: RehearsalDto
  memberById: Map<string, SpaceMemberDto>
  /** Called people without an answer whose free time does not cover the rehearsal. */
  notFree: string[]
  /** null while it is not known. */
  slotsByMember: Map<string, Interval[]> | null
  showName: string
  now: number
  isOver: boolean
  className?: string
}) {
  const t = useTexts()
  const format = useFormat()
  const { memberId: meId } = useSession()
  const nameOf = (id: string) => memberName(t, memberById, id)
  const box = useRef<HTMLDivElement>(null)
  /** Where the names were on the screen just before one of them moves. */
  const place = useRef<{ top: number; scroll: number }>(null)
  const setAnswer = useSetAnswer(r, nameOf, () => {
    if (box.current)
      place.current = {
        top: box.current.getBoundingClientRect().top,
        scroll: window.scrollY,
      }
  })
  /** Somebody will be late: the one field that asks when they will be there. */
  const [asking, setAsking] = useState<{
    memberId: string
    since?: ReturnType<typeof setAnswer>
  } | null>(null)

  const byName = [...r.calledMemberIds].sort((a, b) =>
    compareNames(nameOf(a), nameOf(b))
  )
  const answers = groupAnswers({ ...r, calledMemberIds: byName })
  const order = GROUPS.map((kind) =>
    answers[kind].map((a) => a.memberId).join()
  ).join(";")
  useGlide(box, order)

  /**
   * In another group a name has a new button. After a tap the focus goes along, also when an answer is taken back. The
   * keyboard goes on with the next name where this one was, so that going through a group never leaves it.
   */
  const chosen = useRef<{ memberId: string; bringIntoView: boolean }>(null)
  const focused = useRef<string>(null)
  const focusOn = (memberId: string, bringIntoView: boolean) => {
    const name = box.current?.querySelector<HTMLElement>(
      `[data-glide="${memberId}"]`
    )
    name?.focus({ preventScroll: true })
    // Its place in the list, not the name itself: that is still on its way there.
    if (bringIntoView) name?.closest("li")?.scrollIntoView({ block: "nearest" })
  }
  useLayoutEffect(() => {
    // What falls apart without them is said further up. Browsers without scroll anchoring would let the names jump.
    if (place.current?.scroll === window.scrollY && box.current)
      window.scrollBy(
        0,
        box.current.getBoundingClientRect().top - place.current.top
      )
    place.current = null
    const isLost = document.activeElement === document.body
    if (chosen.current)
      focusOn(chosen.current.memberId, chosen.current.bringIntoView)
    else if (isLost && focused.current) focusOn(focused.current, false)
    chosen.current = null
  }, [order])

  const choose = (
    memberId: string,
    reply: RehearsalReply,
    current: AnswerKind,
    byKey: boolean
  ) => {
    // The answer it already is says nothing new, only "late" may still get its time.
    const since = reply === current ? undefined : setAnswer(memberId, reply)
    if (since) {
      const group = answers[current].map((a) => a.memberId)
      const at = group.indexOf(memberId)
      const next = group[at + 1] ?? group[at - 1]
      const isLate = reply === "late"
      const goesOn = byKey && !isLate && next !== undefined
      chosen.current = {
        memberId: goesOn ? next : memberId,
        // Late: the question for the time stands next to the name, and nobody answers what they cannot see.
        bringIntoView: byKey || isLate,
      }
    }
    setAsking(reply === "late" ? { memberId, since } : null)
  }

  const chase = toRemind(r, meId)
  const detailOf = (answer: Answer, kind: AnswerKind) =>
    kind === "none"
      ? notFree.includes(answer.memberId) &&
        slotsByMember &&
        t.shared.freeTime[
          freeTimeSaid(
            slotsByMember.get(answer.memberId) ?? [],
            Date.parse(r.startsAt),
            now,
            format.timeZone
          )
        ]
      : answerDetail(t, answer, meId)

  return (
    <div
      ref={box}
      className={cn("relative grid grid-cols-[minmax(0,1fr)] gap-5", className)}
      onFocus={({ target }) => {
        focused.current = (target as HTMLElement).dataset.glide ?? null
      }}
      onBlur={() => {
        focused.current = null
      }}
    >
      {GROUPS.filter((kind) => answers[kind].length > 0).map((kind) => (
        <section key={kind}>
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold">
              {t.shared.answers[kind === "none" && isOver ? "silent" : kind]}{" "}
              <span className="font-normal text-muted-foreground">
                {answers[kind].length}
              </span>
            </h4>
            {kind === "none" && !isOver && chase.length > 0 && (
              <CopyButton
                what={t.shared.send.reminder}
                className="max-w-full shrink whitespace-normal"
                text={buildAnswerReminder(t, {
                  names: namesOf(t, chase, memberById),
                  showName,
                  when: format.when(r.startsAt, r.endsAt),
                  link: chatLinks.rehearsals(r.spaceId),
                })}
              />
            )}
          </div>
          {/* Two to a row on a phone, one with very large text. Somebody's own words need the whole row. */}
          <ul className="mt-2 flex flex-wrap items-start gap-2 max-sm:grid max-sm:grid-cols-[repeat(auto-fill,minmax(min(8.5rem,100%),1fr))]">
            {answers[kind].map((answer) => {
              const { memberId } = answer
              const person = {
                name: nameOf(memberId),
                avatarUrl: memberById.get(memberId)?.avatarUrl,
                isMe: memberId === meId,
                detail: detailOf(answer, kind),
              }
              const isAsking = kind === "late" && asking?.memberId === memberId
              return (
                <li
                  key={memberId}
                  // Clear of the tabs above, and of the message and the navigation below.
                  className={cn(
                    "max-w-full scroll-mt-20 scroll-mb-44",
                    (isAsking || saysWhy(answer)) && "max-sm:col-span-full",
                    // With room for the list of times under it. On a phone that message would cover it.
                    isAsking && "w-full scroll-mb-80 max-sm:scroll-mb-[31.5rem]"
                  )}
                >
                  {isOver ? (
                    <span className="flex items-center gap-2 py-1 pr-3 text-sm">
                      <Person {...person} />
                    </span>
                  ) : (
                    <PersonMenu
                      memberId={memberId}
                      peoplePath={`/app/shows/${r.spaceId}/people`}
                      current={kind}
                      onChoose={(reply, byKey) =>
                        choose(memberId, reply, kind, byKey)
                      }
                      {...person}
                    />
                  )}
                  {isAsking && (
                    <TimeField
                      name={person.name}
                      rehearsal={r}
                      note={answer.note}
                      onSave={(time) =>
                        setAnswer(memberId, "late", time, asking.since)
                      }
                      onDone={(byKey) => {
                        if (byKey) focusOn(memberId, true)
                        setAsking(null)
                      }}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

interface PersonProps {
  name: string
  avatarUrl: string | null | undefined
  isMe: boolean
  detail: string | false | null
}

function Person({ name, avatarUrl, isMe, detail }: PersonProps) {
  const t = useTexts()
  return (
    <>
      <MemberAvatar name={name} avatarUrl={avatarUrl} size="sm" />
      <span className="min-w-0 text-left">
        <span className="block leading-tight break-words">
          {name}
          {isMe && ` ${t.common.you}`}
        </span>
        {detail && (
          <span className="block text-xs leading-snug font-normal text-pretty break-words text-muted-foreground">
            {detail}
          </span>
        )}
      </span>
    </>
  )
}

/** A name to tap. The menu has the three answers, the current one ticked, and the way to everything about the person. */
function PersonMenu({
  memberId,
  peoplePath,
  current,
  onChoose,
  ...person
}: PersonProps & {
  memberId: string
  peoplePath: string
  current: AnswerKind
  /** `byKey`: with the keyboard, or by a screen reader. */
  onChoose: (reply: RehearsalReply, byKey: boolean) => void
}) {
  const t = useTexts("show")
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            data-glide={memberId}
            // Round ends for one or two lines, corners when there are more.
            className="h-auto min-h-10 max-w-full justify-start gap-2 rounded-2xl bg-background py-1 pr-3.5 pl-2 text-left whitespace-normal max-sm:w-full pointer-coarse:min-h-11"
          />
        }
      >
        <Person {...person} />
        <span className="sr-only">, {t.rehearsals.answers.writeDown}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52">
        <DropdownMenuRadioGroup value={current}>
          {ANSWER_KINDS.map((reply) => {
            const Icon = ANSWER_ICONS[reply]
            return (
              <DropdownMenuRadioItem
                key={reply}
                value={reply}
                closeOnClick
                onClick={(event) => onChoose(reply, event.detail === 0)}
              >
                <Icon aria-hidden="true" />
                {t.shared.answers[reply]}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          render={<Link to={`${peoplePath}?person=${memberId}`} />}
        >
          {t.rehearsals.answers.openPerson({ name: person.name })}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Longer than from one key to the next: who types "1930" passes 19:00 on the way. */
const SETTLED_MS = 700

/** Optional, so it never takes the focus. Only a time can be chosen: nobody writes a reason for somebody else. */
function TimeField({
  name,
  rehearsal,
  note,
  onSave,
  onDone,
}: {
  name: string
  rehearsal: RehearsalDto
  /** What they said themselves is not offered here, and stays until a time is chosen. */
  note: string
  onSave: (time: string) => void
  /** The field is left. */
  onDone: (byKey: boolean) => void
}) {
  const { answers: words } = useTexts("show").rehearsals
  const format = useFormat()
  const [times] = useState(() => {
    const ahead = arrivalTimes(rehearsal, Date.now()).map(format.time)
    return !/^\d\d:\d\d$/.test(note) || ahead.includes(note)
      ? ahead
      : [note, ...ahead]
  })
  const [time, setTime] = useState(times.includes(note) ? note : "")
  const saved = useRef(time)
  const save = () => {
    if (time === saved.current) return
    saved.current = time
    onSave(time)
  }
  useEffect(() => {
    const timer = window.setTimeout(save, SETTLED_MS)
    return () => window.clearTimeout(timer)
  })
  useLeave(save)
  return (
    <TimeSelect
      times={times}
      emptyLabel={words.noTime}
      placeholder={words.when}
      value={time}
      aria-label={words.whenFor({ name })}
      className="mt-2 max-w-xs"
      onChange={setTime}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return
        event.preventDefault()
        onDone(true)
      }}
      onBlur={() => onDone(false)}
    />
  )
}
