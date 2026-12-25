import { useEffect, useId, useRef, useState } from "react"

import {
  useReplyRehearsalMutation,
  type ShownRehearsal,
} from "@/app/api/endpoints/rehearsals"
import { useSession } from "@/app/session/use-session"
import { SuggestTime } from "@/components/shared/suggest-time"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { RehearsalDto, RehearsalReply as Reply } from "@/contracts/api"
import { LIMITS } from "@/contracts/constants"
import { MINUTE } from "@/contracts/logic"
import { discardDraft, readDraft, writeDraft } from "@/hooks/use-draft"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { ANSWER_ICONS, ANSWER_KINDS } from "@/lib/answer-words"
import { notify } from "@/lib/notify"
import { newsText } from "@/lib/rehearsal-move"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"

export function AnswerIcon({
  reply,
  className,
}: {
  reply: Reply
  className?: string
}) {
  const Icon = ANSWER_ICONS[reply]
  return <Icon className={cn("shrink-0", className)} aria-hidden="true" />
}

/**
 * The three answers. Nothing looks chosen before somebody chose. In a narrow place they share its whole width, so that
 * they stand in one row on a phone of 360 px, in both languages. Only much larger text needs a second one.
 */
export function ReplyButtons({
  chosen,
  onInk = false,
  inPoll = false,
  disabled = false,
  className,
  onChoose,
}: {
  chosen?: Reply
  onInk?: boolean
  /** About one of several times: tinted, as many filled ones under each other would hide everything else. */
  inPoll?: boolean
  disabled?: boolean
  className?: string
  /** `button`: the one that was pressed. */
  onChoose: (reply: Reply, button: Element) => void
}) {
  const t = useTexts()
  const plain = onInk ? "ink-outline" : "outline"
  const filled = inPoll ? "outline" : onInk ? "ink" : "default"
  const words = inPoll ? t.shared.poll.answers : t.shared.answers
  return (
    <div className={cn("@container/answers", className)}>
      <div className="flex flex-wrap gap-2 @max-sm/answers:gap-1.5">
        {ANSWER_KINDS.map((reply) => {
          const Icon = ANSWER_ICONS[reply]
          const isMine = chosen === reply
          return (
            <Button
              key={reply}
              variant={isMine ? filled : plain}
              size={onInk ? "default" : "sm"}
              autoFocus={isMine && !inPoll}
              aria-pressed={isMine}
              aria-disabled={disabled || undefined}
              className={cn(
                "@max-sm/answers:flex-auto @max-sm/answers:gap-1 @max-sm/answers:px-1.5 @max-sm/answers:text-[0.8125rem]",
                inPoll &&
                  "aria-pressed:border-primary aria-pressed:ink-tint aria-pressed:hover:ink-tint"
              )}
              onClick={(event) => onChoose(reply, event.currentTarget)}
            >
              {isMine && <Icon aria-hidden="true" />}
              {words[reply]}
            </Button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * One tap answers a rehearsal. Until then no answer looks chosen. "Late" and "can't" offer a short note, because
 * the coordinator's next question is always "how late?" or "why?". An answer that a show admin wrote down says so until
 * the person gives their own, which may be the same one. `onInk`: placed on a coloured poster. `besideDate`: in a row
 * of a list (`@container/day`) that begins with a `DateStub`. Where that is narrow the buttons go on under the date.
 */
export function RehearsalReply({
  rehearsal,
  onInk = false,
  besideDate = false,
  className,
}: {
  rehearsal: ShownRehearsal &
    Pick<
      RehearsalDto,
      "replies" | "previous" | "changedAt" | "again" | "canSuggestTime"
    >
  onInk?: boolean
  besideDate?: boolean
  className?: string
}) {
  const t = useTexts()
  const words = t.shared.reply
  const { memberId } = useSession()
  const [send] = useReplyRehearsalMutation()
  const questionId = useId()
  const saidId = useId()
  const readersId = useId()
  const { replies } = rehearsal

  // What was just said counts from the tap on, and until the server's own list changes afterwards. Without it a note would
  // go out with the old answer. `over` null: it is on its way.
  const [saved, setSaved] = useState<{
    reply: Reply
    note: string
    setBy: null
    over: typeof replies | null
  } | null>(null)
  const latest = useRef(replies)
  useEffect(() => {
    latest.current = replies
  })
  const mine =
    saved && (saved.over === null || saved.over === replies)
      ? saved
      : replies.find((r) => r.memberId === memberId)
  /** Counts the answers given here: a slow one must not touch what was said after it. */
  const turn = useRef(0)

  /** What the person is doing here. null until they touch it, so nothing takes the focus on arrival. */
  const [step, setStep] = useState<"choosing" | "noting" | "done" | null>(null)
  const changeButton = useRef<HTMLButtonElement>(null)
  const question = useRef<HTMLDivElement>(null)
  const isAsking = !mine || step === "choosing"
  useEffect(() => {
    // The button or field they used is gone now.
    if (step === "done") changeButton.current?.focus()
    // The rehearsal moved while they wrote, and the field went with their answer, or an answer was refused. Not to a
    // button: whoever goes on typing would press it.
    if (
      (step === "noting" || step === "choosing") &&
      isAsking &&
      document.activeElement === document.body
    )
      question.current?.focus({ preventScroll: true })
  }, [step, isAsking])

  const now = useNow()
  const format = useFormat()
  const draftKey = `reply.${rehearsal.id}`
  /** They were asked when they will be there, and closed it. */
  const askedKey = `asked-when.${rehearsal.id}`
  const [typed, setTyped] = useState(() => readDraft<string>(draftKey) || null)
  const note = typed ?? mine?.note ?? ""

  const type = (text: string | null) => {
    setTyped(text)
    if (text === null) discardDraft(draftKey)
    else writeDraft(draftKey, text)
  }

  const save = async (reply: Reply, text: string, next: "noting" | "done") => {
    if (!memberId) return
    const mineNow = ++turn.current
    const before = { saved, typed, step }
    setSaved({ reply, note: text, setBy: null, over: null })
    // On the way to the note, what was typed before the rehearsal moved is still theirs to send.
    if (next === "done") setTyped(null)
    setStep(next)
    try {
      await send({ rehearsal, memberId, reply, note: text }).unwrap()
      if (mineNow !== turn.current) return
      setSaved({ reply, note: text, setBy: null, over: latest.current })
      if (next === "done") discardDraft(draftKey)
    } catch (error) {
      if (mineNow === turn.current) {
        setSaved(before.saved)
        setTyped(before.typed)
        // Asked again, the keyboard goes on from the question.
        setStep(before.step ?? "choosing")
      }
      notify.failed(error, words.failed, {
        retry: () => void save(reply, text, next),
      })
    }
  }

  if (isAsking)
    return (
      <div
        ref={question}
        role="group"
        tabIndex={-1}
        aria-labelledby={questionId}
        className={cn("grid gap-2 outline-none", className)}
      >
        <p id={questionId} className={onInk ? "font-semibold" : undefined}>
          {words.question}
        </p>
        <ReplyButtons
          chosen={mine?.reply}
          onInk={onInk}
          className={cn(
            besideDate && "@min-[16rem]/day:@max-[26rem]/day:-ml-16"
          )}
          onChoose={(reply) => {
            if (reply !== mine?.reply)
              void save(reply, "", reply === "yes" ? "done" : "noting")
            // The same answer keeps its note. If somebody else wrote it down, it is their own now.
            else if (mine.setBy) void save(reply, mine.note, "done")
            else setStep("done")
          }}
        />
      </div>
    )

  const canNote = mine.reply !== "yes"
  // They said "late" to one of several times, where nobody asks when they will be there.
  const asksWhen =
    mine.reply === "late" &&
    !mine.note &&
    step === null &&
    newsText(t, rehearsal, now, format) !== null &&
    !readDraft(askedKey)
  const noting = canNote && (step === "noting" || typed !== null || asksWhen)
  const changed = note.trim() !== mine.note
  const quiet = onInk ? "ink-ghost" : "ghost"

  return (
    <div className={cn("grid gap-1", className)}>
      <div className="flex flex-wrap items-center gap-x-4">
        <p id={saidId} className="flex items-center gap-2 font-semibold">
          <AnswerIcon reply={mine.reply} className="size-5" />
          {mine.setBy
            ? words.writtenBy[mine.reply]({
                name: mine.setBy.memberId && mine.setBy.name,
              })
            : words.said[mine.reply]}
        </p>
        {/* Pulled left by their own padding, so the words line up when the buttons wrap. */}
        <div className="-ml-2 flex flex-wrap [&_button]:px-2">
          <Button
            ref={changeButton}
            variant={quiet}
            size="sm"
            aria-describedby={saidId}
            onClick={() => setStep("choosing")}
          >
            {t.common.change}
          </Button>
          {canNote && !noting && (
            <Button
              variant={quiet}
              size="sm"
              aria-describedby={saidId}
              onClick={() => setStep("noting")}
            >
              {mine.note ? words.editNote : words.addNote}
            </Button>
          )}
          {canNote && rehearsal.canSuggestTime && (
            <SuggestTime
              variant={quiet}
              id={rehearsal.id}
              spaceId={rehearsal.spaceId}
              minutes={
                (Date.parse(rehearsal.endsAt) -
                  Date.parse(rehearsal.startsAt)) /
                MINUTE
              }
              times={[rehearsal, ...(rehearsal.again?.times ?? [])]}
              poll={null}
              fallbackFocus={() => changeButton.current}
            />
          )}
        </div>
      </div>
      {mine.note && !noting && (
        <p
          className={cn(
            "text-pretty wrap-anywhere",
            !onInk && "text-muted-foreground"
          )}
        >
          “{mine.note}”
        </p>
      )}
      {noting && (
        <form
          className="flex max-w-md flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (changed) void save(mine.reply, note.trim(), "done")
            else {
              type(null)
              setStep("done")
              writeDraft(askedKey, true)
            }
          }}
        >
          <Input
            autoFocus={step === "noting"}
            value={note}
            maxLength={LIMITS.replyNoteMax}
            onFocus={() => setStep("noting")}
            onChange={(event) => type(event.target.value)}
            aria-label={words.note}
            aria-describedby={readersId}
            placeholder={
              mine.reply === "late" ? words.noteWhenLate : words.noteOptional
            }
            className="min-w-32 flex-1 text-foreground"
          />
          <Button type="submit" variant={onInk ? "ink" : "default"}>
            {changed ? words.send : t.common.done}
          </Button>
          <p
            id={readersId}
            className={cn(
              "basis-full text-sm text-pretty",
              !onInk && "text-muted-foreground"
            )}
          >
            {words.whoReads}
          </p>
        </form>
      )}
    </div>
  )
}
