import type { KeyboardEvent, RefObject } from "react"

import { useListRehearsalsQuery } from "@/app/api/endpoints/rehearsals"
import { CopyButton } from "@/components/shared/copy-button"
import type { SpaceMemberDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { chatLinks } from "@/lib/chat-links"
import { buildPersonReminder } from "@/lib/chat-messages"
import { FillFreeTimeButton } from "@/pages/availability/fill-free-time-button"
import type { PeopleContext } from "@/pages/show/people/people-context"
import { inLineup, type PersonSong } from "@/pages/show/people/people-model"
import { PersonActions } from "@/pages/show/people/person-actions"
import { PersonFreeTime } from "@/pages/show/people/person-free-time"
import { PersonParts } from "@/pages/show/people/person-parts"
import { PersonRehearsals } from "@/pages/show/people/person-rehearsals"
import { PersonSongs } from "@/pages/show/people/person-songs"
import {
  freeDays,
  personSummary,
  rehearsalsOf,
} from "@/pages/show/people/person-summary"
import { useTexts } from "@/texts"

/**
 * "How is Linh doing?" The answer in one sentence, then what it is made of. What to do about something stands right
 * where it is said. Rehearsals, free time and the messages are for show admins only.
 */
export function PersonDetails({
  id,
  person,
  songs,
  context,
  onClose,
  nameButton,
}: {
  id: string
  person: SpaceMemberDto
  /** Null while the songs are still loading. */
  songs: PersonSong[] | null
  context: PeopleContext
  onClose: () => void
  /** The keyboard goes back to it when the song it came from is no longer theirs. */
  nameButton: RefObject<HTMLElement | null>
}) {
  const { space, meId, freeTime, now, isOver } = context
  const { canManage } = space
  /** Rehearsals and free time are about what is still ahead. */
  const seesPlans = canManage && !isOver
  const t = useTexts("show")
  const format = useFormat()
  const booked = useListRehearsalsQuery(space.id, { skip: !seesPlans })

  const isMe = person.memberId === meId
  const lineupSongs = songs && inLineup(songs)
  const rehearsals =
    booked.data && seesPlans
      ? rehearsalsOf(person.memberId, booked.data, now)
      : null
  const free =
    freeTime.slotsByMember &&
    freeDays(
      freeTime.slotsByMember.get(person.memberId) ?? [],
      now,
      format.timeZone
    )

  const unanswered = rehearsals?.filter(({ answer }) => !answer) ?? []
  // Nobody has to say when they are free before there is something to rehearse with them.
  const owesFreeTime =
    seesPlans && free?.length === 0 && (lineupSongs?.length ?? 0) > 0
  const { home, rehearsals: answerAt, freeTime: markAt } = chatLinks

  const closeOnEscape = (event: KeyboardEvent<HTMLElement>) => {
    // A dialog that was opened from here is not inside this element. Its own Escape is not for the row.
    const isInside = event.currentTarget.contains(event.target as Node)
    if (event.key === "Escape" && isInside && !event.defaultPrevented) onClose()
  }

  return (
    <div
      id={id}
      onKeyDown={closeOnEscape}
      className="grid grid-cols-[minmax(0,1fr)] gap-6 pt-1 pb-8 md:ps-13"
    >
      <div className="grid justify-items-start gap-3">
        <p className="max-w-prose text-pretty">
          {personSummary(t, {
            isMe,
            songs: lineupSongs && lineupSongs.length,
            rehearsals,
            freeDays: free && free.length,
            isOver,
          })}
        </p>
        {!isMe && seesPlans && (
          <div className="flex flex-wrap gap-2 empty:hidden">
            {(unanswered.length > 0 || owesFreeTime) && (
              <CopyButton
                what={t.shared.send.reminder}
                text={buildPersonReminder(t, {
                  name: person.name,
                  showName: space.name,
                  rehearsals: unanswered.map(({ rehearsal: r }) =>
                    format.when(r.startsAt, r.endsAt)
                  ),
                  freeTime: owesFreeTime,
                  link:
                    unanswered.length === 0
                      ? markAt()
                      : owesFreeTime
                        ? home()
                        : answerAt(space.id),
                })}
              />
            )}
            {/* Always here, also when there is free time already: whoever has just filled it in finds it again. */}
            {free && (
              <FillFreeTimeButton
                people={[person]}
                kind={free.length === 0 ? "full" : "change"}
                fallbackFocus={() => nameButton.current}
              />
            )}
          </div>
        )}
        {canManage && !isMe && person.capabilities.length === 0 && (
          <PersonParts person={person} />
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-6 lg:grid-cols-2">
        <PersonSongs
          person={person}
          songs={songs}
          context={context}
          nameButton={nameButton}
        />
        {seesPlans && (
          <div className="grid content-start gap-6 lg:max-w-sm">
            <PersonRehearsals
              spaceId={space.id}
              rehearsals={rehearsals}
              isError={booked.isError}
              onRetry={() => void booked.refetch()}
            />
            <PersonFreeTime
              person={person}
              isMe={isMe}
              days={free}
              help={freeTime.helpByMember?.get(person.memberId) ?? null}
              isError={freeTime.isError}
              onRetry={freeTime.refetch}
            />
          </div>
        )}
      </div>
      {(isMe || canManage) && (
        <PersonActions person={person} isMe={isMe} context={context} />
      )}
    </div>
  )
}
