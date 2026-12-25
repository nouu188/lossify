import { useState } from "react"

import { useGetHomeQuery } from "@/app/api/endpoints/home"
import { useSuggestTimeMutation } from "@/app/api/endpoints/rehearsal-polls"
import { useGetSpaceQuery } from "@/app/api/endpoints/spaces"
import { useSession } from "@/app/session/use-session"
import { DateField } from "@/components/shared/date-field"
import { PendingButton } from "@/components/shared/pending-button"
import { Pills } from "@/components/shared/pills"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { TimeSelect } from "@/components/shared/time-select"
import { FieldError } from "@/components/states/field-error"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { toast } from "@/lib/toasts"
import type { PollTimeDto, RehearsalPollDto } from "@/contracts/api"
import { MINUTE, zonedParts, zonedToInstant } from "@/contracts/logic"
import { why } from "@/contracts/problems"
import { useFormat } from "@/hooks/use-format"
import { useNow } from "@/hooks/use-now"
import { useOwnFreeTime } from "@/hooks/use-own-free-time"
import { chatLinks } from "@/lib/chat-links"
import { minutesBetweenHm, timeOptions } from "@/lib/clock"
import { notify } from "@/lib/notify"
import { pollNameSent, spanOfTime, timesToSuggest } from "@/lib/polls"
import { problemMessage } from "@/lib/problem"
import { sendLabel, sendMessage } from "@/lib/send-message"
import { useTexts } from "@/texts"

/** The rehearsal that somebody has another time for. */
export interface Suggesting {
  id: string
  spaceId: string
  minutes: number
  /** All that it has: those to choose from, and its own when it is set. */
  times: Pick<PollTimeDto, "startsAt" | "endsAt">[]
  /** While everybody chooses. null: it is set, and only whoever runs it hears of another time. */
  poll: RehearsalPollDto | null
}

/**
 * Another time for a rehearsal: one of those when the reader is free, or a day and a start. The length is that of the
 * rehearsal.
 */
export default function SuggestTimeDialog({
  id,
  spaceId,
  minutes,
  times,
  poll,
  open,
  fallbackFocus,
  onOpenChange,
}: Suggesting & {
  fallbackFocus: () => HTMLElement | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTexts()
  const words = t.shared.poll.form
  const format = useFormat()
  const { timeZone } = format
  const now = useNow()
  const { workspaceId } = useSession()
  const { data: space } = useGetSpaceQuery(spaceId)
  const { data: home } = useGetHomeQuery(workspaceId ?? "", {
    skip: !workspaceId,
  })
  const { slots } = useOwnFreeTime()
  const [suggest, { isLoading }] = useSuggestTimeMutation()

  const usualStart = times[0]
    ? zonedParts(Date.parse(times[0].startsAt), timeZone).hm
    : "19:00"
  const nothing = { date: "", start: usualStart }
  const [chosen, setChosen] = useState(nothing)
  const [error, setError] = useState<{ field: "date" | "all"; text: string }>()
  const choose = (next: Partial<typeof chosen>) => {
    setChosen({ ...chosen, ...next })
    setError(undefined)
  }
  const close = (isOpen: boolean) => {
    onOpenChange(isOpen)
    setError(undefined)
  }

  const free = timesToSuggest({
    slots: slots ?? [],
    busy:
      home?.shows
        .flatMap((show) => show.nextRehearsals)
        .filter((r) => r.id !== id)
        .map(spanOfTime) ?? [],
    taken: times.map(spanOfTime),
    minutes,
    usualStart,
    showAt: space ? Date.parse(space.eventAt) : Infinity,
    now,
    timeZone,
  })

  const send = async () => {
    if (!chosen.date) {
      setError({ field: "date", text: why("rehearsal/no-day") })
      document.getElementById("suggested-date")?.focus()
      return
    }
    const start = zonedToInstant(chosen.date, chosen.start, timeZone)
    const startsAt = start.toISOString()
    try {
      const saved = await suggest({
        sid: spaceId,
        id,
        isSet: !poll,
        body: { startsAt },
      }).unwrap()
      onOpenChange(false)
      setChosen(nothing)
      // Somebody may have begun to choose again with everybody meanwhile.
      if (saved.state !== "open") return notify.success(words.forAdmins)
      const message = t.copied.poll.timeAdded({
        show: space?.name ?? "",
        name: pollNameSent(t, saved),
        when: format.when(
          startsAt,
          new Date(start.getTime() + minutes * MINUTE).toISOString()
        ),
        link: chatLinks.rehearsal(spaceId, id),
      })
      const added: string = toast.add({
        title: words.added,
        type: "success",
        timeout: 10000,
        actionProps: {
          children: sendLabel(t.shared.send.times),
          onClick: () => {
            toast.close(added)
            void sendMessage(message)
          },
        },
      })
    } catch (error) {
      // Somebody has set the time or taken the rehearsal away: there is nothing to suggest any more.
      if (notify.refused(error, words.failed)) onOpenChange(false)
      else setError({ field: "all", text: problemMessage(error, words.failed) })
    }
  }

  const dateError = error?.field === "date" ? error.text : undefined
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={close}
      fallbackFocus={fallbackFocus}
      title={t.shared.poll.suggest}
      description={words.length({ minutes, isSet: !poll })}
      footer={
        <>
          <Button variant="outline" onClick={() => close(false)}>
            {t.common.cancel}
          </Button>
          <PendingButton pending={isLoading} onClick={() => void send()}>
            {words.send}
          </PendingButton>
        </>
      }
    >
      <div className="grid gap-5">
        {free.length > 0 && (
          <div className="grid gap-2">
            <p id="when-free" className="text-sm font-semibold">
              {words.free}
            </p>
            <Pills
              aria-labelledby="when-free"
              options={free.map(({ start, end }) => {
                const { ymd, hm } = zonedParts(start, timeZone)
                return {
                  key: String(start),
                  label: t.dates.dayAndTime(
                    format.dayShort(new Date(start).toISOString()),
                    format.timeRange(
                      new Date(start).toISOString(),
                      new Date(end).toISOString()
                    )
                  ),
                  isChosen: chosen.date === ymd && chosen.start === hm,
                  onChoose: () => choose({ date: ymd, start: hm }),
                }
              })}
            />
          </div>
        )}
        <div className="grid gap-2">
          {free.length > 0 && (
            <p className="text-sm font-semibold">{words.other}</p>
          )}
          <div className="grid grid-cols-[1.6fr_1fr] items-start gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="suggested-date">{words.date}</Label>
              <DateField
                id="suggested-date"
                value={chosen.date}
                onChange={(date) => choose({ date })}
                error={dateError}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="suggested-start">{words.start}</Label>
              <TimeSelect
                id="suggested-start"
                value={chosen.start}
                // It ends on the same day.
                times={timeOptions({ current: chosen.start }).filter(
                  (hm) => minutesBetweenHm(hm, "24:00") >= minutes
                )}
                onChange={(start) => choose({ start })}
              />
            </div>
          </div>
          <div role="alert">
            <FieldError
              message={error?.field === "all" ? error.text : undefined}
            />
          </div>
        </div>
      </div>
    </ResponsiveDialog>
  )
}
