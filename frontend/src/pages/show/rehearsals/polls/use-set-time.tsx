import { useRef, useState, type ReactNode } from "react"

import { useSetTimeMutation } from "@/app/api/endpoints/rehearsal-polls"
import type {
  PollTimeDto,
  RehearsalDto,
  RehearsalPollDto,
  RehearsalWarning,
} from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { notify } from "@/lib/notify"
import { isConflict, type ApiError } from "@/lib/problem"
import { PlaceDialog } from "@/pages/show/rehearsals/polls/place-dialog"
import { useTexts } from "@/texts"

/** A time that has just been set here. */
export interface TimeSet {
  /** The question as it was. */
  poll: RehearsalPollDto
  rehearsal: RehearsalDto
  warnings: RehearsalWarning[]
  /** null: somebody else had set the same time a moment before, so it is theirs to undo. */
  undoId: string | null
}

/** Sets a time with one press. Where nobody has said the place yet it asks for that first: render `dialog` once. */
export function useSetTime(onSet: (set: TimeSet) => void) {
  const { poll: words } = useTexts().shared
  const format = useFormat()
  const [send, { isLoading, originalArgs }] = useSetTimeMutation()
  const [asking, setAsking] = useState<{
    poll: RehearsalPollDto
    time: PollTimeDto
  } | null>(null)
  /** What says so takes the focus itself, once it is there. */
  const isSet = useRef(false)
  const done = (set: TimeSet) => {
    isSet.current = true
    setAsking(null)
    onSet(set)
  }

  const save = async (
    poll: RehearsalPollDto,
    time: PollTimeDto,
    location?: string
  ) => {
    if (isLoading) return
    try {
      const result = await send({
        sid: poll.spaceId,
        id: poll.id,
        body: { timeId: time.id, version: poll.version, location },
      }).unwrap()
      done({ poll, ...result })
    } catch (error) {
      const { problem } = error as ApiError
      const current = problem?.current as RehearsalDto | undefined
      // Pressed twice, or by two people: it is what they wanted.
      if (
        problem?.code === "poll/closed" &&
        current?.startsAt === time.startsAt
      ) {
        done({ poll, rehearsal: current, warnings: [], undoId: null })
        return
      }
      if (typeof (error as ApiError).status === "number") setAsking(null)
      if (isConflict(error)) notify.error(words.hasChanged)
      else
        notify.failed(error, words.notSet, {
          retry: () => void save(poll, time, location),
        })
    }
  }

  const dialog: ReactNode = asking && (
    <PlaceDialog
      when={format.dayTimeRange(asking.time.startsAt, asking.time.endsAt)}
      pending={isLoading}
      finalFocus={() => (isSet.current ? false : null)}
      onClose={() => setAsking(null)}
      onChoose={(place) => void save(asking.poll, asking.time, place)}
    />
  )

  return {
    setTime: (poll: RehearsalPollDto, time: PollTimeDto) => {
      isSet.current = false
      if (poll.location) void save(poll, time)
      else setAsking({ poll, time })
    },
    /** The time that is on its way. */
    settingId: isLoading ? originalArgs?.body.timeId : undefined,
    dialog,
  }
}
