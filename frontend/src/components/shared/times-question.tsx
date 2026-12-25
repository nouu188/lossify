import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"

import { useSession } from "@/app/session/use-session"
import { TakeBack } from "@/components/shared/own-wish"
import { PendingButton } from "@/components/shared/pending-button"
import { AnswerIcon, ReplyButtons } from "@/components/shared/rehearsal-reply"
import { Button } from "@/components/ui/button"
import type {
  PollTimeDto,
  RehearsalPollDto,
  RehearsalReply,
} from "@/contracts/api"
import { todayYmd, type Interval } from "@/contracts/logic"
import { useAnswerTimes } from "@/hooks/use-answer-times"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { dayOfYmd } from "@/lib/month-grid"
import {
  answerOf,
  isNeededIn,
  openTimes,
  timesInFreeTime,
  whoComes,
} from "@/lib/polls"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

/** "2 h, club room. Answer by Sat 26 Dec". */
export function PollFacts({
  poll: { minutes, location, answerBy },
  className,
}: {
  poll: Pick<RehearsalPollDto, "minutes" | "location" | "answerBy">
  className?: string
}) {
  const { poll: words } = useTexts().shared
  return (
    <p className={cn("text-sm text-pretty text-muted-foreground", className)}>
      {words.about({ minutes, place: location })}{" "}
      {answerBy && <AnswerBy ymd={answerBy} />}
    </p>
  )
}

export function AnswerBy({ ymd }: { ymd: string }) {
  const { poll: words } = useTexts().shared
  const isToday = ymd === todayYmd(useFormat().timeZone, useNow())
  return (
    <span className={cn(isToday && "font-semibold text-foreground")}>
      {words.answerBy({ day: isToday ? null : dayOfYmd(ymd) })}
    </span>
  )
}

/**
 * "When can you come?", with the three answers for each time. One tap answers, and the same one again takes it back.
 * Whoever has answered everything before finds it folded up, and nothing folds or moves under a finger. Somebody who is not
 * needed only reads the times.
 */
export function TimesQuestion({
  poll,
  times = poll.times,
  freeTime,
  detail,
  onSet,
  settingId,
  isAskedBy = false,
  isUnfolded = false,
  children,
}: {
  poll: RehearsalPollDto
  /** It says already who suggests these times. */
  isAskedBy?: boolean
  /** They came to change their answers. */
  isUnfolded?: boolean
  /** Only these. */
  times?: PollTimeDto[]
  /** The reader's own. null: not known. */
  freeTime: Interval[] | null
  /** Under a time instead of who can come: for whoever runs it. */
  detail?: (time: PollTimeDto) => ReactNode
  /** Sets a time that may be set. */
  onSet: (time: PollTimeDto) => void
  /** The one that is on its way to be set. */
  settingId?: string
  /** Buttons that go with changing the answers. */
  children?: ReactNode
}) {
  const t = useTexts()
  const words = t.shared.poll
  const { memberId: meId } = useSession()
  const answer = useAnswerTimes(poll)
  const isNeeded = isNeededIn(poll, meId)
  const open = isNeeded ? openTimes({ times }, meId) : []
  const [isFolded, setIsFolded] = useState(
    isNeeded && open.length === 0 && !isUnfolded
  )
  // Somebody has added a time. It is a question again, and stays one until the next visit.
  if (isFolded && open.length > 0) setIsFolded(false)

  // Until the next visit a time that somebody adds stands at the end, wherever its day is.
  const [order, setOrder] = useState(() => times.map((time) => time.id))
  const added = times.filter((time) => !order.includes(time.id))
  if (added.length > 0) setOrder([...order, ...added.map((time) => time.id)])

  /** Answered with one press each. The rest stays open: to be free at other hours is no "no". */
  const [pressedFor, setPressedFor] = useState<{
    free: string[]
    rest: string[]
  }>({ free: [], rest: [] })
  const free = timesInFreeTime(open, freeTime ?? [])
  const answeredBy = (ids: string[], reply: RehearsalReply) =>
    times.filter(
      (time) => ids.includes(time.id) && answerOf(time, meId)?.reply === reply
    ).length
  const byFreeTime = answeredBy(pressedFor.free, "yes")
  const answerAll = (what: "free" | "rest", some: PollTimeDto[]) => {
    setPressedFor({
      ...pressedFor,
      [what]: [...pressedFor[what], ...some.map((time) => time.id)],
    })
    const reply = what === "free" ? "yes" : "no"
    void answer(some.map((time) => ({ timeId: time.id, reply })))
  }

  const question = useRef<HTMLDivElement>(null)
  const isUnfolding = useRef(false)
  useEffect(() => {
    // The button they used is gone now.
    if (isUnfolding.current) question.current?.focus({ preventScroll: true })
    isUnfolding.current = false
  }, [isFolded])

  /** What an answer says further up can take another line. The button under the finger stays where it is. */
  const pressed = useRef<{ button: Element; top: number; scroll: number }>(null)
  useLayoutEffect(() => {
    if (!pressed.current) return
    const { button, top, scroll } = pressed.current
    pressed.current = null
    if (scroll === window.scrollY)
      window.scrollBy(0, button.getBoundingClientRect().top - top)
  })

  return (
    <div className="@container/times grid grid-cols-[minmax(0,1fr)]">
      {isNeeded && !isFolded && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div ref={question} tabIndex={-1} className="outline-none">
            <p className="font-semibold">{words.question}</p>
            <p className="text-sm text-pretty text-muted-foreground">
              {words.whoSees}
            </p>
            {poll.minutesBefore !== null && (
              <p className="mt-1 text-sm font-medium text-pretty">
                {words.longer({
                  before: poll.minutesBefore,
                  now: poll.minutes,
                })}
              </p>
            )}
          </div>
          <FreeTimePlace
            free={free.length}
            answered={byFreeTime}
            onUse={() => answerAll("free", free)}
          />
        </div>
      )}
      <ul className="divide-y">
        {inOrder(times, order).map((time) => (
          <TimeLine
            key={time.id}
            poll={poll}
            time={time}
            isAsking={isNeeded && !isFolded}
            isFolded={isFolded}
            isAskedBy={isAskedBy}
            detail={detail?.(time)}
            onAnswer={(reply, button) => {
              pressed.current = {
                button,
                top: button.getBoundingClientRect().top,
                scroll: window.scrollY,
              }
              void answer([{ timeId: time.id, reply }])
            }}
            onSet={() => onSet(time)}
            isSetting={settingId === time.id}
          />
        ))}
      </ul>
      {(isFolded || children || byFreeTime > 0) && (
        <div className="flex flex-wrap items-center gap-2 pt-1 pb-2 empty:hidden">
          {isFolded && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                isUnfolding.current = true
                setIsFolded(false)
              }}
            >
              {words.change}
            </Button>
          )}
          {children}
          {/* Far from the other one, so that nobody says it with a second tap. */}
          {byFreeTime > 0 && free.length === 0 && open.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => answerAll("rest", open)}
            >
              {words.restNo(open.length)}
            </Button>
          )}
          {open.length === 0 && answeredBy(pressedFor.rest, "no") > 0 && (
            <Done>{words.allAnswered}</Done>
          )}
        </div>
      )}
    </div>
  )
}

/** The ones that were there first keep their place. */
const inOrder = (times: PollTimeDto[], order: string[]) => {
  const place = ({ id }: PollTimeDto) =>
    order.includes(id) ? order.indexOf(id) : order.length
  return [...times].sort((a, b) => place(a) - place(b))
}

/**
 * One press for every time in the reader's free time. What it did stands in its place then, as a second tap of a quick hand
 * must not find another button there.
 */
function FreeTimePlace({
  free,
  answered,
  onUse,
}: {
  /** Open times that suit the reader. */
  free: number
  /** How many the button has answered. */
  answered: number
  onUse: () => void
}) {
  const { poll: words } = useTexts().shared
  if (free === 0 && answered === 0) return null
  return (
    <div className="flex min-h-8 items-center pointer-coarse:min-h-11">
      {free > 0 ? (
        <Button variant="outline" size="sm" onClick={onUse}>
          {words.useFreeTime}
        </Button>
      ) : (
        <Done>{words.usedFreeTime(answered)}</Done>
      )}
    </div>
  )
}

/** Stands where a button was, and takes over its focus. */
function Done({ children }: { children: string }) {
  const line = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (document.activeElement === document.body)
      line.current?.focus({ preventScroll: true })
  }, [])
  return (
    <p
      ref={line}
      tabIndex={-1}
      className="text-sm font-medium text-muted-foreground outline-none"
    >
      {children}
    </p>
  )
}

function TimeLine({
  poll,
  time,
  isAsking,
  isFolded,
  isAskedBy,
  detail,
  onAnswer,
  onSet,
  isSetting,
}: {
  poll: RehearsalPollDto
  time: PollTimeDto
  isAsking: boolean
  isFolded: boolean
  isAskedBy: boolean
  detail: ReactNode
  /** null: they take it back. */
  onAnswer: (reply: RehearsalReply | null, button: Element) => void
  onSet: () => void
  isSetting: boolean
}) {
  const t = useTexts()
  const words = t.shared.poll
  const format = useFormat()
  const id = useId()
  const { memberId: meId } = useSession()
  const mine = answerOf(time, meId)
  const comes = detail ? null : whoComes(t, time, meId, isFolded)
  const { suggestedBy, clash } = time
  const isMine = suggestedBy?.memberId === meId

  return (
    <li
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 py-4 @max-[14rem]/times:grid-cols-[minmax(0,1fr)]",
        // On a computer everything about a time stands in one line.
        "@2xl/times:grid-cols-[minmax(0,1fr)_auto] @2xl/times:gap-x-6",
        detail &&
          time.canSet &&
          "@2xl/times:grid-cols-[minmax(0,1fr)_auto_auto]"
      )}
    >
      <p
        id={id}
        className="min-w-0 self-center font-semibold text-pretty @2xl/times:self-start"
      >
        {format.dayTimeRange(time.startsAt, time.endsAt)}
      </p>
      <div className="col-span-full -mt-1.5 grid gap-0.5 text-sm text-pretty wrap-anywhere text-muted-foreground empty:hidden @2xl/times:col-span-1 @2xl/times:col-start-1">
        {isFolded && mine && (
          <p className="flex items-center gap-1.5 text-base font-semibold text-foreground">
            <AnswerIcon reply={mine.reply} className="size-4" />
            {words.said[mine.reply]}
          </p>
        )}
        {mine?.setBy && (
          <p>
            {words.addedBy({ name: mine.setBy.memberId && mine.setBy.name })}
          </p>
        )}
        {suggestedBy && !isAskedBy && (
          <div className="flex flex-wrap items-center gap-x-4">
            <p>
              {words.suggestedBy({ name: isMine ? null : suggestedBy.name })}
            </p>
            {isMine && time.canRemove && <TakeBack poll={poll} time={time} />}
          </div>
        )}
        {comes?.settled && (
          <p className="font-semibold text-foreground">{comes.settled}</p>
        )}
        {comes?.who && <p>{comes.who}</p>}
        {detail}
        {clash && (
          <p className="font-medium text-warning-text">
            {t.home.later.sameTime({ show: clash })}
          </p>
        )}
      </div>
      {isAsking && (
        <div
          role="group"
          aria-labelledby={id}
          className="col-span-full @2xl/times:col-span-1 @2xl/times:col-start-2 @2xl/times:row-span-3 @2xl/times:row-start-1 @2xl/times:w-80"
        >
          <ReplyButtons
            inPoll
            chosen={mine?.reply}
            onChoose={(reply, button) =>
              onAnswer(reply === mine?.reply ? null : reply, button)
            }
          />
        </div>
      )}
      {time.canSet && (
        <PendingButton
          pending={isSetting}
          variant="outline"
          size="sm"
          aria-describedby={id}
          onClick={onSet}
          className={cn(
            "@max-[14rem]/times:justify-self-start @min-[14rem]/times:@max-2xl/times:col-start-2 @min-[14rem]/times:@max-2xl/times:row-start-1",
            detail
              ? "@2xl/times:col-start-3 @2xl/times:row-span-3 @2xl/times:row-start-1"
              : "@2xl/times:col-start-1 @2xl/times:justify-self-start"
          )}
        >
          {words.set}
        </PendingButton>
      )}
    </li>
  )
}
