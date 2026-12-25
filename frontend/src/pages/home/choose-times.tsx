import { lazy, Suspense, useState } from "react"
import { Link } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { PendingButton } from "@/components/shared/pending-button"
import { SuggestTime } from "@/components/shared/suggest-time"
import {
  AnswerBy,
  PollFacts,
  TimesQuestion,
} from "@/components/shared/times-question"
import { Button } from "@/components/ui/button"
import type { HomeShowDto, PollTimeDto } from "@/contracts/api"
import type { Interval } from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { landOn } from "@/lib/land-on"
import { openTimes, pollName, readyTimes, whoComes } from "@/lib/polls"
import { loadTimeSetPanel } from "@/pages/home/load-time-set-panel"
import type { HomePoll } from "@/pages/home/home-polls"
import {
  useSetTime,
  type TimeSet,
} from "@/pages/show/rehearsals/polls/use-set-time"
import { useTexts } from "@/texts"

const TimeSetPanel = lazy(loadTimeSetPanel)

/**
 * Rehearsals whose time is being chosen, for those they need. The one that has to be answered first asks right here; the
 * others wait in one line each. Whoever has answered reads that, and sets a time as soon as nobody is missing.
 */
export function ChooseTimes({
  polls,
  freeTime,
}: {
  /** `pollsOnHome` */
  polls: HomePoll[]
  /** The reader's own. null: not known. */
  freeTime: Interval[] | null
}) {
  const { poll: words } = useTexts().shared
  const { memberId: meId } = useSession()
  /** Stays open for this visit, also once everything is answered. Nothing opens by itself later. */
  const [opened, setOpened] = useState(() =>
    polls
      .filter(({ poll }) => openTimes(poll, meId).length > 0)
      .slice(0, 1)
      .map(({ poll }) => poll.id)
  )
  const [pressed, setPressed] = useState<string>()
  const [sets, setSets] = useState<
    { show: HomeShowDto["space"]; set: TimeSet }[]
  >([])
  const { setTime, settingId, dialog } = useSetTime((set) => {
    const show = polls.find(({ poll }) => poll.id === set.poll.id)?.show
    if (show) setSets((before) => [{ show, set }, ...before])
  })
  const isSet = (id: string) => sets.some(({ set }) => set.poll.id === id)
  const left = polls.filter(({ poll }) => !isSet(poll.id))
  if (left.length === 0 && sets.length === 0) return null

  return (
    <section aria-labelledby="choosing-times" className="min-w-0 not-last:mb-6">
      <h2
        id="choosing-times"
        tabIndex={-1}
        className="font-poster text-section outline-none"
      >
        {words.title}
      </h2>
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-6">
        {sets.map(({ show, set }) => (
          <Suspense key={set.poll.id}>
            <TimeSetPanel
              set={set}
              showName={show.name}
              namesShow
              onUndone={() => {
                setSets((before) => before.filter((s) => s.set !== set))
                landOn(document.getElementById("choosing-times"))
              }}
            />
          </Suspense>
        ))}
        {left.map((item) => {
          const { poll } = item
          return opened.includes(poll.id) ? (
            <Question
              key={poll.id}
              {...item}
              freeTime={freeTime}
              takesFocus={pressed === poll.id}
              onSet={(time) => setTime(poll, time)}
              settingId={settingId}
            />
          ) : (
            <OneLine
              key={poll.id}
              {...item}
              onOpen={() => {
                setPressed(poll.id)
                setOpened([...opened, poll.id])
              }}
              onSet={(time) => setTime(poll, time)}
              settingId={settingId}
            />
          )
        })}
      </div>
      {dialog}
    </section>
  )
}

/** What it is about: the show and the songs, and the time that it has until there is another one. */
function Title({ show, poll, rehearsal }: HomePoll) {
  const t = useTexts()
  const format = useFormat()
  return (
    <>
      <h3 className="leading-snug font-semibold text-pretty wrap-anywhere">
        <Link
          to={`/app/shows/${show.id}/rehearsals?answers=${poll.id}`}
          className="underline-offset-4 hover:underline"
        >
          {t.home.choosing.of({ show: show.name, name: pollName(t, poll) })}
        </Link>
      </h3>
      {rehearsal && (
        <p className="text-sm text-pretty">
          {t.shared.poll.present({
            when: format.when(rehearsal.startsAt, rehearsal.endsAt),
          })}
        </p>
      )}
    </>
  )
}

/**
 * Only about the times that were open when it came, and those that have been added since. Whoever has answered them all comes
 * to change something, and finds every one.
 */
function Question({
  show,
  poll,
  rehearsal,
  freeTime,
  takesFocus,
  onSet,
  settingId,
}: HomePoll & {
  freeTime: Interval[] | null
  takesFocus: boolean
  onSet: (time: PollTimeDto) => void
  settingId: string | undefined
}) {
  const { memberId: meId } = useSession()
  const open = openTimes(poll, meId)
  const [atFirst] = useState(() => poll.times.map((time) => time.id))
  const [isUnfolded] = useState(open.length === 0)
  const [asked, setAsked] = useState<string[]>(isUnfolded ? atFirst : [])
  // Also a time they have just suggested themselves.
  const added = poll.times
    .filter((time) => open.includes(time) || !atFirst.includes(time.id))
    .map((time) => time.id)
    .filter((id) => !asked.includes(id))
  if (added.length > 0) setAsked([...asked, ...added])
  const ready = readyTimes(poll)
  return (
    <div
      id={`poll-${poll.id}`}
      tabIndex={-1}
      ref={(node) => {
        if (takesFocus) node?.focus({ preventScroll: true })
      }}
      className="grid grid-cols-[minmax(0,1fr)] gap-2 outline-none"
    >
      <div>
        <Title show={show} poll={poll} rehearsal={rehearsal} />
        <PollFacts poll={poll} />
        {poll.note && (
          <p className="text-sm text-pretty wrap-anywhere whitespace-pre-line text-muted-foreground">
            {poll.note}
          </p>
        )}
      </div>
      <TimesQuestion
        poll={poll}
        times={poll.times
          .filter((time) => asked.includes(time.id))
          // Those that somebody would miss are set in the show, where it says who.
          .map((time) => ({ ...time, canSet: ready.includes(time) }))}
        isUnfolded={isUnfolded}
        freeTime={freeTime}
        onSet={onSet}
        settingId={settingId}
      >
        {poll.canAddTime && (
          <SuggestTime
            id={poll.id}
            spaceId={poll.spaceId}
            minutes={poll.minutes}
            times={poll.times}
            poll={poll}
            fallbackFocus={() => document.getElementById(`poll-${poll.id}`)}
          />
        )}
      </TimesQuestion>
    </div>
  )
}

function OneLine({
  show,
  poll,
  rehearsal,
  onOpen,
  onSet,
  settingId,
}: HomePoll & {
  onOpen: () => void
  onSet: (time: PollTimeDto) => void
  settingId: string | undefined
}) {
  const t = useTexts()
  const { memberId: meId } = useSession()
  const isAnswered = openTimes(poll, meId).length === 0
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1 basis-48">
          <Title show={show} poll={poll} rehearsal={rehearsal} />
          <p className="text-sm text-pretty text-muted-foreground">
            {isAnswered
              ? t.home.choosing.answered
              : poll.answerBy && <AnswerBy ymd={poll.answerBy} />}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onOpen}>
          {isAnswered ? t.shared.poll.change : t.home.choosing.answer}
        </Button>
      </div>
      {isAnswered &&
        readyTimes(poll).map((time) => (
          <ReadyTime
            key={time.id}
            time={time}
            isSetting={settingId === time.id}
            onSet={() => onSet(time)}
          />
        ))}
    </div>
  )
}

/** Nobody is missing then, so one press ends the question for everybody. */
function ReadyTime({
  time,
  isSetting,
  onSet,
}: {
  time: PollTimeDto
  isSetting: boolean
  onSet: () => void
}) {
  const t = useTexts()
  const format = useFormat()
  const { memberId: meId } = useSession()
  const id = `ready-${time.id}`
  const comes = whoComes(t, time, meId)
  return (
    <div className="flex items-center justify-between gap-x-4 py-1">
      <div className="min-w-0">
        <p id={id} className="font-semibold">
          {format.dayTimeRange(time.startsAt, time.endsAt)}
        </p>
        <p className="text-sm">{comes && (comes.settled || comes.who)}</p>
      </div>
      <PendingButton
        variant="outline"
        size="sm"
        aria-describedby={id}
        pending={isSetting}
        onClick={onSet}
      >
        {t.shared.poll.set}
      </PendingButton>
    </div>
  )
}
