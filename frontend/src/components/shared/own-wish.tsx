import { useRemoveTimeMutation } from "@/app/api/endpoints/rehearsal-polls"
import { useSession } from "@/app/session/use-session"
import { Button } from "@/components/ui/button"
import type {
  PollTimeDto,
  RehearsalDto,
  RehearsalPollDto,
} from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { notify } from "@/lib/notify"
import { answerOf } from "@/lib/polls"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"
import { unbroken } from "@/texts/say"

/**
 * The reader's own wish for another time, under their answer to a rehearsal that is set. Nobody but whoever runs it knows of
 * that. `onInk`: on a coloured poster.
 */
export function OwnWish({
  rehearsal: { again },
  onInk = false,
  className,
}: {
  rehearsal: Pick<RehearsalDto, "again">
  onInk?: boolean
  className?: string
}) {
  const { poll: words } = useTexts().shared
  const format = useFormat()
  const { memberId } = useSession()
  if (!again || again.state === "open") return null
  const isKept = again.state === "kept"
  return again.times
    .filter((time) => answerOf(time, memberId))
    .map((time) => {
      const { day, time: range } = format.when(time.startsAt, time.endsAt)
      const when = { day, time: unbroken(range) }
      return (
        <div
          key={time.id}
          className={cn("flex flex-wrap items-center gap-x-4", className)}
        >
          <p className="text-pretty">
            {isKept ? words.mineKept({ when }) : words.mine({ when })}
          </p>
          {!isKept && <TakeBack poll={again} time={time} onInk={onInk} />}
        </div>
      )
    })
}

/** For whoever suggested a time, as long as nobody else has answered it. */
export function TakeBack({
  poll,
  time,
  onInk = false,
}: {
  poll: RehearsalPollDto
  time: PollTimeDto
  onInk?: boolean
}) {
  const { poll: words } = useTexts().shared
  const [remove, { isLoading }] = useRemoveTimeMutation()
  const takeBack = async (button: HTMLElement) => {
    if (isLoading) return
    // The button goes with the time.
    const stays =
      document.getElementById(`poll-${poll.id}`) ??
      button.closest("li")?.querySelector<HTMLElement>("h3, a") ??
      document.getElementById("main")
    try {
      await remove({ sid: poll.spaceId, id: poll.id, timeId: time.id }).unwrap()
      stays?.focus({ preventScroll: true })
    } catch (error) {
      notify.failed(error, words.notTakenBack, {
        retry: () => void takeBack(button),
      })
    }
  }
  return (
    <Button
      variant={onInk ? "ink-ghost" : "ghost"}
      size="sm"
      aria-disabled={isLoading || undefined}
      onClick={(event) => void takeBack(event.currentTarget)}
      className={cn("-ml-2 px-2", !onInk && "text-foreground")}
    >
      {words.takeBack}
    </Button>
  )
}
