import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react"
import { Link, useNavigate } from "react-router-dom"

import { BackLink } from "@/components/shared/back-link"
import { PageHeader } from "@/components/shared/page-header"
import { PendingButton } from "@/components/shared/pending-button"
import { ConflictNotice } from "@/components/states/conflict-notice"
import { LiveRegion } from "@/components/states/live-region"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  addDaysYmd,
  lineupSongIds,
  zonedParts,
  type Interval,
} from "@/contracts/logic"
import { useFormat } from "@/hooks/use-format"
import { useShowOver } from "@/hooks/use-show-over"
import { useViewParams } from "@/hooks/use-view-params"
import { useWayBack } from "@/hooks/use-way-back"
import { chatLinks } from "@/lib/chat-links"
import { buildAvailabilityReminder } from "@/lib/chat-messages"
import { dayOfYmd, mondayOf } from "@/lib/month-grid"
import { minutesBetweenHm } from "@/lib/clock"
import { cn } from "@/lib/utils"
import type { Likelihood } from "@/pages/show/rehearsals/planner/attendance"
import {
  isPoll,
  savedTimes,
  whyNot,
  withTime,
  type Planned,
} from "@/pages/show/rehearsals/planner/chosen-times"
import { FindTime } from "@/pages/show/rehearsals/planner/find-time"
import { severalTimes } from "@/pages/show/rehearsals/planner/late-parts"
import { RunOrder } from "@/pages/show/rehearsals/planner/run-order"
import { SavedPanel } from "@/pages/show/rehearsals/planner/saved-panel"
import { SongStep } from "@/pages/show/rehearsals/planner/song-step"
import { useChosenTimes } from "@/pages/show/rehearsals/planner/use-chosen-times"
import {
  useConsequences,
  type PlannerData,
} from "@/pages/show/rehearsals/planner/use-consequences"
import { useRehearsalForm } from "@/pages/show/rehearsals/planner/use-rehearsal-form"
import { useSaveRehearsal } from "@/pages/show/rehearsals/planner/use-save-rehearsal"
import { WhenStep } from "@/pages/show/rehearsals/planner/when-step"
import { WhereStep } from "@/pages/show/rehearsals/planner/where-step"
import { WhoPanel } from "@/pages/show/rehearsals/planner/who-panel"
import { usePollActions } from "@/pages/show/rehearsals/polls/use-poll-actions"
import {
  addMinutesToHm,
  changesInWords,
  messageName,
  namesOf,
  newsOf,
  valuesForAnother,
  valuesFromPoll,
  valuesFromRehearsal,
  warningText,
  type RehearsalFormValues,
} from "@/pages/show/rehearsals/rehearsal-model"
import {
  removalOf,
  useRehearsalActions,
} from "@/pages/show/rehearsals/use-rehearsal-actions"
import { WarningsList } from "@/pages/show/rehearsals/warnings-list"
import { useTexts } from "@/texts"

/** What the next form takes over from the one that has just been saved. */
export interface Again {
  values: RehearsalFormValues
  byHour: boolean
  /** Monday of the week that was on show. */
  week: string | null
}

/**
 * Plan or edit a rehearsal in the order a coordinator thinks. A new one: which songs, when, where, because the times
 * depend on the songs. A booked one mostly moves, so when and where come first. What each choice means for people stays
 * in view next to it. Mounted once everything has loaded.
 */
export function Planner({
  data,
  onlyTimes = false,
  prefillSongIds,
  prefillStart,
  opensByHour,
  again,
  onAnother,
  recentLocations,
  takeFocus,
}: {
  data: PlannerData
  /** Other times for a rehearsal that has one: nothing but the times. */
  onlyTimes?: boolean
  prefillSongIds: string[]
  /** A time that was chosen on the way here. */
  prefillStart?: number
  /** Somebody comes to see when the people of the show are free. */
  opensByHour: boolean
  again?: Again
  onAnother: (again: Again) => void
  recentLocations: string[]
  /** It replaces what the reader was using. */
  takeFocus: boolean
}) {
  const {
    space,
    rehearsal,
    poll,
    songById,
    memberById,
    showNames,
    freeTime,
    meId,
    timeZone,
    now,
  } = data
  /** What is being changed. undefined: it is a new one. */
  const planned = rehearsal ?? poll
  const listHref = `/app/shows/${space.id}/rehearsals`
  const navigate = useNavigate()
  const wayBack = useWayBack(`/app/shows/${space.id}`, listHref)
  const t = useTexts("show")
  const { planner } = t
  const format = useFormat()
  const panel = useRef<HTMLElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const when = useRef<HTMLHeadingElement>(null)
  const times = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (takeFocus) title.current?.focus({ preventScroll: true })
  }, [takeFocus])
  const opensAtTimes = opensByHour || again !== undefined
  useEffect(() => {
    if (!opensAtTimes) return
    const show = () => times.current?.scrollIntoView({ block: "nearest" })
    when.current?.focus({ preventScroll: true })
    show()
    // The letters may still be on their way, and with them the place moves. Not away from somebody who is reading already.
    const y = window.scrollY
    void document.fonts?.ready.then(() => window.scrollY === y && show())
  }, [opensAtTimes])
  const rehearsalForm = useRehearsalForm({
    spaceId: space.id,
    rehearsal: planned,
    onlyTimes,
    prefillSongIds,
    prefillStart,
    byHour: opensByHour,
    again: again?.values,
    timeZone,
  })
  const {
    form,
    base,
    valuesOf,
    values,
    usualStart,
    change,
    continueFrom,
    errorFor,
    clearDraft,
  } = rehearsalForm
  const saving = useSaveRehearsal({
    spaceId: space.id,
    rehearsal: planned,
    onlyTimes,
    timeZone,
    listHref,
    form: rehearsalForm,
  })
  const { newer } = saving
  const facts = useConsequences(data, values)
  const { together } = values
  const several = useChosenTimes({
    values,
    change,
    saved: savedTimes(planned),
    times: facts.times,
    meId,
  })
  const [byHour, setByHour] = useState(again?.byHour ?? opensByHour)
  // The week on show goes with the chosen time, until somebody turns to another one.
  const chosenWeek =
    facts.span && mondayOf(zonedParts(facts.span.start, timeZone).ymd)
  const { view, setView } = useViewParams()
  const [turned, setTurned] = useState({
    from: chosenWeek,
    to: again?.week ?? view.week ?? chosenWeek,
  })
  // Of several times the first one decides, as long as nobody has turned.
  const [first] = facts.times
  const week =
    (turned.from === chosenWeek ? turned.to : chosenWeek) ??
    (first ? mondayOf(zonedParts(first.start, timeZone).ymd) : null)
  const isOver = useShowOver(space)
  const actions = useRehearsalActions({
    space,
    songById,
    memberById,
    onDeleted: () => {
      clearDraft()
      navigate(listHref)
    },
  })
  const choosing = usePollActions({
    space,
    songById,
    memberById,
    onCancelled: () => {
      clearDraft()
      navigate(listHref)
    },
  })

  if (saving.chosen) {
    const { poll: chosen, isNew } = saving.chosen
    return (
      <SavedPanel
        heading={isNew ? t.polls.planner.started : planner.saved.changed}
        text={t.polls.planner.startedText}
        send={{
          message: choosing.messageFor(chosen, rehearsal),
          what: t.shared.send.times,
        }}
        // Those of every time were in view while choosing.
        warnings={[]}
        backTo={`${listHref}?answers=${chosen.id}`}
        onAnother={
          planned
            ? undefined
            : () =>
                onAnother({
                  values: valuesForAnother(valuesFromPoll(chosen, timeZone)),
                  byHour,
                  week,
                })
        }
      />
    )
  }

  if (saving.saved) {
    const { result, previous } = saving.saved
    // Writing down when a past rehearsal really was is no news to anybody.
    const wasBefore = Date.parse(result.rehearsal.endsAt) <= data.now
    return (
      <SavedPanel
        heading={
          rehearsal && (!previous || wasBefore)
            ? planner.saved.changed
            : planner.saved[newsOf(result.rehearsal, previous)]
        }
        send={
          wasBefore
            ? null
            : {
                message: actions.messageFor(result.rehearsal, previous),
                what: messageName(t, result.rehearsal, previous),
              }
        }
        // Who is not free was in view while planning.
        warnings={result.warnings
          .filter((w) => w.type !== "not-free")
          .map((w) => warningText(t, w, memberById, showNames))}
        // Where the people who are called to it stand, so that the next one is in reach too.
        backTo={`${listHref}?answers=${result.rehearsal.id}`}
        onAnother={
          rehearsal
            ? undefined
            : () =>
                onAnother({
                  values: valuesForAnother(
                    valuesFromRehearsal(result.rehearsal, timeZone)
                  ),
                  byHour,
                  week,
                })
        }
      />
    )
  }

  const step = { values, change, errorFor }
  const { calledIds, span, attendees } = facts
  /** Null when there is nobody to speak of. */
  const say = (likelihood: Likelihood, words: (people: number) => string) => {
    const count = attendees?.filter((a) => a.likelihood === likelihood).length
    return count ? words(count) : null
  }
  const isAhead = span !== null && span.end > now
  const chosenCount =
    facts.times.length > 0 ? t.polls.planner.chosen(facts.times.length) : null
  const free =
    say("can", planner.who.free) ??
    (attendees?.length && isAhead ? planner.who.free(0) : null)
  const cannot = say("cannot", planner.who.cannot)
  const otherTimes = say("other-times", planner.who.otherTimes)
  // Nobody's free time is loaded for a week that is over.
  const unsure = isAhead ? say("unsure", planner.who.unsure) : null
  const isoSpan = span && {
    start: new Date(span.start).toISOString(),
    end: new Date(span.end).toISOString(),
  }
  /** null: nobody but the reader is missing. `monday`: about that week. */
  const reminderFor = (ids: string[], monday?: string) => {
    const others = ids.filter((id) => id !== meId)
    const isEveryone =
      values.fullCast &&
      others.length > 1 &&
      calledIds.every((id) => id === meId || others.includes(id))
    return others.length === 0
      ? null
      : buildAvailabilityReminder(t, {
          names: isEveryone ? null : namesOf(t, others, memberById),
          shows: [space.name],
          week: monday
            ? {
                first: dayOfYmd(monday),
                last: dayOfYmd(addDaysYmd(monday, 6)),
              }
            : undefined,
          link: chatLinks.freeTime(monday),
        })
  }
  const pickStart = (start: number, hour?: Interval) => {
    const { ymd, hm } = zonedParts(start, timeZone)
    if (together) {
      // The week stays under the hand, whichever time is the first one then.
      if (byHour) setTurned({ from: chosenWeek, to: mondayOf(ymd) })
      several.toggle(start, hour)
      return
    }
    // Late in the evening there may be less left of the day.
    const durationMinutes = Math.min(
      values.durationMinutes,
      minutesBetweenHm(hm, "24:00")
    )
    change({
      date: ymd,
      start: hm,
      end: addMinutesToHm(hm, durationMinutes),
      durationMinutes,
    })
  }
  /** What is chosen already goes along, both ways. */
  const chooseTogether = (next: boolean) => {
    const { span, times } = facts
    setTurned({ from: next ? null : chosenWeek, to: week })
    if (next)
      change({
        together: true,
        ...(span &&
          !whyNot(span.start, values.durationMinutes, { now, timeZone }) && {
            ...withTime(values, [], span.start),
            date: "",
          }),
      })
    else if (values.date || times.length === 0) change({ together: false })
    else {
      const { ymd, hm } = zonedParts(times[0].start, timeZone)
      change({
        together: false,
        date: ymd,
        start: hm,
        end: addMinutesToHm(hm, values.durationMinutes),
      })
    }
  }
  /** Songs that left the lineup cannot be rehearsed, and the form says so. */
  const save = (wanted: RehearsalFormValues, onto?: Planned) =>
    void saving.save(
      {
        ...wanted,
        songIds: wanted.songIds.filter((id) =>
          lineupSongIds(space.lineup).includes(id)
        ),
      },
      onto
    )
  const showPeople = () => {
    panel.current?.scrollIntoView({ block: "start" })
    panel.current?.focus({ preventScroll: true })
  }
  const saveButton = (
    <PendingButton type="submit" pending={saving.saving}>
      {(onlyTimes ? rehearsal?.again?.state === "open" : planned)
        ? planner.save
        : together
          ? t.polls.planner.start
          : planner.book}
    </PendingButton>
  )

  const songStep = (
    <Step title={planner.songs.question}>
      <SongStep
        {...step}
        spaceId={space.id}
        lineupSongs={facts.lineupSongs}
        timesBooked={facts.timesBooked}
        beingChosen={facts.beingChosen}
        castSize={memberById.size}
        removedCount={facts.removedCount}
        editing={planned !== undefined}
      />
      {!values.fullCast && facts.pickedSongs.length > 0 && (
        <RunOrder
          songs={facts.pickedSongs}
          memberById={memberById}
          startLabels={
            facts.songStarts?.map((ms) =>
              format.time(new Date(ms).toISOString())
            ) ?? null
          }
          durationMinutes={values.durationMinutes}
          onReorder={(songIds) => change({ songIds })}
        />
      )}
    </Step>
  )

  return (
    <form
      noValidate
      className="@container"
      onSubmit={(event) => {
        const element = event.currentTarget
        void form.handleSubmit(
          (wanted) => save(wanted),
          // The fields are marked invalid on the next paint.
          () =>
            requestAnimationFrame(() =>
              element
                .querySelector<HTMLElement>('[aria-invalid="true"]')
                ?.focus()
            )
        )(event)
      }}
    >
      <BackLink {...wayBack} className="-mt-2 mb-2">
        {t.common.pages.rehearsals}
      </BackLink>
      <PageHeader
        titleRef={title}
        title={
          onlyTimes
            ? t.polls.again.choose
            : planned
              ? t.rehearsals.edit
              : t.common.planRehearsal
        }
      >
        {isOver
          ? planner.forShowOver({ show: space.name })
          : planner.forShow({
              show: space.name,
              days: format.daysUntil(space.eventAt, now),
            })}
      </PageHeader>

      {base && newer && (
        // Follows the reader: it can appear while they are far down the form.
        <div className="sticky top-4 z-20 mt-6 rounded-lg bg-background">
          <ConflictNotice
            name={isPoll(newer) ? undefined : newer.updatedBy?.name}
            what={
              changesInWords(t, valuesOf(base), valuesOf(newer)) || undefined
            }
            changedAt={isPoll(newer) ? undefined : newer.updatedAt}
            onUseTheirs={() => continueFrom(newer, false)}
            onApplyMine={() => save(continueFrom(newer, true), newer)}
          />
        </div>
      )}

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-x-14 gap-y-10 @4xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
          {!planned && songStep}
          <Step title={planner.when.question} titleRef={when}>
            {!planned && (
              <ToggleGroup
                aria-label={t.polls.planner.how}
                variant="segmented"
                spacing={1}
                className="max-sm:w-full"
                value={[together ? "together" : "now"]}
                onValueChange={([next]) =>
                  next && chooseTogether(next === "together")
                }
              >
                <ToggleGroupItem value="now" className="max-sm:grow">
                  {t.polls.planner.now}
                </ToggleGroupItem>
                <ToggleGroupItem value="together" className="max-sm:grow">
                  {t.polls.planner.together}
                </ToggleGroupItem>
              </ToggleGroup>
            )}
            <WhenStep
              {...step}
              data={data}
              askedAgain={facts.askedAgain}
              several={
                together && (
                  <severalTimes.Part
                    {...step}
                    data={data}
                    times={facts.times}
                    onAdd={several.add}
                    onRemove={several.remove}
                  />
                )
              }
              onlyTimes={onlyTimes}
            >
              {!freeTime.isClosed && (
                <FindTime
                  data={data}
                  facts={facts}
                  placeRef={times}
                  songsPicked={values.fullCast || facts.pickedSongs.length > 0}
                  durationMinutes={values.durationMinutes}
                  usualStart={usualStart}
                  chosen={together ? facts.times : span ? [span] : []}
                  several={together}
                  byHour={byHour}
                  onByHour={(next) => {
                    setTurned({ from: chosenWeek, to: week })
                    setByHour(next)
                  }}
                  week={week}
                  onWeek={(to) => {
                    setTurned({ from: chosenWeek, to })
                    setView({ week: to })
                  }}
                  reminderFor={reminderFor}
                  onPick={pickStart}
                />
              )}
            </WhenStep>
          </Step>
          {!onlyTimes && (
            <Step title={planner.where.question}>
              <WhereStep
                {...step}
                isOptional={together}
                recentLocations={recentLocations}
              />
            </Step>
          )}
          {planned && !onlyTimes && songStep}
          {poll && (
            <Button
              type="button"
              variant="destructive"
              className="justify-self-start"
              disabled={choosing.cancelling}
              onClick={() => choosing.requestCancel(poll)}
            >
              {planner.removeThis.cancel}
            </Button>
          )}
          {rehearsal && !onlyTimes && (
            <Button
              type="button"
              variant="destructive"
              className="justify-self-start"
              disabled={actions.deleting}
              onClick={() => actions.requestDelete(rehearsal)}
            >
              {planner.removeThis[removalOf(rehearsal, now)]}
            </Button>
          )}
        </div>

        <aside
          ref={panel}
          tabIndex={-1}
          aria-label={planner.who.title}
          className="flex min-w-0 scroll-mt-4 flex-col rounded-xl bg-muted outline-none @4xl:sticky @4xl:top-8 @4xl:max-h-[calc(100dvh-4rem)]"
        >
          <div className="grid gap-1 p-5 pb-4">
            <h2 className="text-lg leading-snug font-semibold">
              {isoSpan
                ? format.dayTimeRange(isoSpan.start, isoSpan.end)
                : (chosenCount ?? planner.who.noTime)}
            </h2>
            <p>
              {planner.who.calledFor({
                people: calledIds.length,
                minutes: values.durationMinutes,
                aside: (words) => words,
              })}
            </p>
            {cannot && (
              <p className="font-semibold text-warning-text">{cannot}</p>
            )}
            {attendees && (
              <p className="empty:hidden">
                <Counts words={[free, otherTimes, unsure]} />
              </p>
            )}
            <WarningsList
              className="mt-1"
              items={facts.warnings.map((w) =>
                warningText(t, w, memberById, showNames)
              )}
            />
          </div>
          {/* Focusable, so the names can be scrolled with the keyboard. */}
          <div
            role="region"
            aria-label={planner.who.people}
            tabIndex={0}
            className="min-h-0 overflow-y-auto border-t p-5"
          >
            <WhoPanel
              calledIds={calledIds}
              attendees={attendees}
              span={span}
              wholeCast={values.fullCast}
              memberById={memberById}
              showNames={showNames}
              // No free time is asked for a week that is over.
              reminder={reminderFor(
                facts.unknownIds,
                isAhead && chosenWeek ? chosenWeek : undefined
              )}
            />
          </div>
          {/* Until the page is scrolled the panel reaches below the window: its buttons stay in view. */}
          <div className="sticky bottom-0 flex flex-wrap gap-2 rounded-b-xl border-t bg-muted p-5 @max-4xl:hidden">
            {saveButton}
            <Button
              variant="outline"
              nativeButton={false}
              render={
                <Link
                  {...wayBack}
                  onClick={(event) => {
                    clearDraft()
                    wayBack.onClick?.(event)
                  }}
                />
              }
            >
              {/* Next to "Cancel this rehearsal" a plain "Cancel" could be taken for it. */}
              {planned ? planner.discard : t.common.cancel}
            </Button>
          </div>
        </aside>
      </div>

      <LiveRegion
        message={
          attendees && isoSpan
            ? listed(
                format.dayTimeRange(isoSpan.start, isoSpan.end),
                free,
                cannot,
                otherTimes,
                unsure
              )
            : (chosenCount ?? planner.who.called(calledIds.length))
        }
      />
      {/* With very large text: the time, who can't make it, and the button below them. */}
      <div className="sticky bottom-(--offline) z-10 -mx-4 mt-8 flex items-center justify-between gap-4 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:-mx-8 md:px-8 md:py-4 @max-[16rem]:flex-col @max-[16rem]:items-stretch @max-[16rem]:gap-1 @max-[16rem]:pt-1 @4xl:hidden">
        <button
          type="button"
          onClick={showPeople}
          className="min-h-11 min-w-0 rounded-sm text-left text-sm leading-snug @max-[16rem]:min-h-[44px]"
        >
          <span
            className={cn(
              "block font-semibold",
              !cannot &&
                "@max-[16rem]:underline @max-[16rem]:underline-offset-4"
            )}
          >
            {isoSpan
              ? t.dates.dayAndTime(
                  format.dayShort(isoSpan.start),
                  format.timeRange(isoSpan.start, isoSpan.end)
                )
              : (chosenCount ??
                planner.who.calledFor({
                  people: calledIds.length,
                  minutes: values.durationMinutes,
                  aside: (words) => (
                    <span className="@max-[16rem]:hidden">{words}</span>
                  ),
                }))}
          </span>
          {free && <span className="block @max-[16rem]:hidden">{free}</span>}
          <span
            className={cn(
              "block text-muted-foreground underline underline-offset-4",
              !cannot && "@max-[16rem]:hidden"
            )}
          >
            {cannot && (
              <span className="font-medium text-warning-text">{cannot}</span>
            )}
            <span className="[text-decoration:inherit] @max-[16rem]:hidden">
              {cannot && (otherTimes || unsure) && ", "}
              <Counts words={[otherTimes, unsure]} />
            </span>
            {!cannot &&
              !otherTimes &&
              !unsure &&
              (attendees ? planner.who.seeWhoComes : planner.who.seeWho)}
          </span>
        </button>
        {saveButton}
      </div>
      {actions.dialog}
      {choosing.dialog}
      {several.dialog}
    </form>
  )
}

const listed = (...words: (string | null)[]) => words.filter(Boolean).join(", ")

/** The same to look at. A line ends between two counts, not inside of one. An `inline-block` takes no underline by itself. */
const Counts = ({ words }: { words: (string | null)[] }) =>
  words.filter(Boolean).map((count, i, { length }) => (
    <Fragment key={count}>
      <span className="inline-block [text-decoration:inherit]">
        {count}
        {i < length - 1 && ","}
      </span>{" "}
    </Fragment>
  ))

function Step({
  title,
  titleRef,
  children,
}: {
  title: string
  /** Where the keyboard begins when somebody comes for this step. */
  titleRef?: Ref<HTMLHeadingElement>
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="grid grid-cols-[minmax(0,1fr)] gap-5"
    >
      <h2
        ref={titleRef}
        id={id}
        tabIndex={titleRef ? -1 : undefined}
        className="font-poster text-section outline-none"
      >
        {title}
      </h2>
      {children}
    </section>
  )
}
