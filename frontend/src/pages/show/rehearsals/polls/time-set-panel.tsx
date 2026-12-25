import { useEffect, useRef } from "react"

import { useUnsetTimeMutation } from "@/app/api/endpoints/rehearsal-polls"
import { useSession } from "@/app/session/use-session"
import { CopyButton } from "@/components/shared/copy-button"
import { PendingButton } from "@/components/shared/pending-button"
import { useFormat } from "@/hooks/use-format"
import { landOn } from "@/lib/land-on"
import { notify } from "@/lib/notify"
import { pollName } from "@/lib/polls"
import { isConflict, isDuplicate, problemMessage } from "@/lib/problem"
import type { TimeSet } from "@/pages/show/rehearsals/polls/use-set-time"
import {
  chatMessage,
  newsName,
  warningText,
} from "@/pages/show/rehearsals/rehearsal-model"
import { useScheduleData } from "@/pages/show/rehearsals/use-schedule-data"
import { WarningsList } from "@/pages/show/rehearsals/warnings-list"
import { useTexts } from "@/texts"

/**
 * Right after a time was set: what it is now, what to keep in mind, and the text for the others, as Lossify tells nobody.
 * It stays until the page is left.
 */
export default function TimeSetPanel({
  set: { poll, rehearsal, warnings, undoId },
  showName,
  namesShow = false,
  onUndone,
}: {
  set: TimeSet
  showName: string
  /** Among those of other shows. */
  namesShow?: boolean
  /** The question is back. */
  onUndone: () => void
}) {
  const t = useTexts("show")
  const words = t.shared.poll
  const format = useFormat()
  const { memberId: meId } = useSession()
  const { songById, memberById, hasData } = useScheduleData(rehearsal.spaceId)
  const [unset, { isLoading }] = useUnsetTimeMutation()
  const title = useRef<HTMLHeadingElement>(null)
  const panel = useRef<HTMLElement>(null)
  useEffect(() => landOn(title.current, panel.current), [rehearsal.id])

  const undo = async () => {
    if (!undoId) return
    try {
      await unset({
        sid: rehearsal.spaceId,
        id: rehearsal.id,
        undoId,
      }).unwrap()
      // A time that was only suggested leaves a rehearsal with the one from before.
      notify.success(poll.state === "open" ? words.unset : t.polls.again.kept)
      onUndone()
    } catch (error) {
      notify.error(
        isConflict(error)
          ? words.changedSince
          : isDuplicate(error)
            ? words.oldTimeTaken
            : problemMessage(error, words.changedSince)
      )
    }
  }

  const name = pollName(t, poll)

  return (
    <section
      ref={panel}
      className="grid scroll-mt-20 scroll-mb-24 grid-cols-[minmax(0,1fr)] gap-3 rounded-xl bg-muted p-4"
    >
      <div>
        <h3
          ref={title}
          tabIndex={-1}
          className="text-lg leading-snug font-semibold text-pretty wrap-anywhere outline-none"
        >
          {words.isSet({
            when: format.when(rehearsal.startsAt, rehearsal.endsAt),
            place: rehearsal.location,
          })}
        </h3>
        <p className="text-sm text-pretty wrap-anywhere">
          {namesShow ? t.home.choosing.of({ show: showName, name }) : name}
        </p>
      </div>
      <WarningsList
        items={warnings
          // Who is not free was in view before.
          .filter((w) => w.type !== "not-free")
          .map((w) => warningText(t, w, memberById))}
      />
      <div className="flex flex-wrap gap-2">
        {hasData && (
          <CopyButton
            what={newsName(t, rehearsal, Date.parse(rehearsal.changedAt ?? ""))}
            className="bg-background"
            text={chatMessage(
              t,
              rehearsal,
              {
                meId,
                isManager: poll.canManage,
                format,
                showName,
                songById,
                memberById,
              },
              rehearsal.previous
            )}
          />
        )}
        {undoId && (
          <PendingButton
            variant="ghost"
            size="sm"
            pending={isLoading}
            onClick={() => void undo()}
          >
            {t.common.undo}
          </PendingButton>
        )}
      </div>
    </section>
  )
}
