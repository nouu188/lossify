import type { ReactNode, RefObject } from "react"
import { Link } from "react-router-dom"

import { CopyButton } from "@/components/shared/copy-button"
import { Button } from "@/components/ui/button"
import type { RehearsalDto, SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { chatLinks } from "@/lib/chat-links"
import {
  buildAnswerReminder,
  buildAvailabilityReminder,
  buildPartsReminder,
} from "@/lib/chat-messages"
import { cn } from "@/lib/utils"
import { FillFreeTimeButton } from "@/pages/availability/fill-free-time-button"
import type { OpenThing } from "@/pages/show/people/people-open"
import { usePersonSheets } from "@/pages/show/people/use-person-sheets"
import { useTexts } from "@/texts"

/** Above the list while a chip is on: what it says about these people, and the one thing to do about it. */
export function OpenLine({
  id,
  text,
  several = false,
  children,
}: {
  /** Of the text, for the buttons beside it. */
  id?: string
  text: string
  /** More than one button. On a phone they stand under the text. */
  several?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-4 rounded-xl bg-muted md:py-3 md:pr-4 md:pl-4",
        several
          ? "max-md:flex-col max-md:items-stretch max-md:gap-3 max-md:p-4"
          : "py-2 pr-2 pl-4"
      )}
    >
      <p
        id={id}
        className="min-w-0 flex-1 font-semibold text-pretty max-md:text-sm"
      >
        {text}
      </p>
      {children}
    </div>
  )
}

/** People are asked for what they can do themselves. Songs and the parts of a single person are for the show admin. */
export function OpenAction({
  thing,
  people,
  space,
  toAnswer,
  heading,
  describedBy,
}: {
  thing: OpenThing
  /** Without the reader. */
  people: SpaceMemberDto[]
  space: SpaceDto
  toAnswer: RehearsalDto | undefined
  /** Of the list. The keyboard goes on there when this line is gone. */
  heading: RefObject<HTMLElement | null>
  /** The text of this line. */
  describedBy: string
}) {
  const t = useTexts("show")
  const format = useFormat()
  const { chooseParts } = usePersonSheets()
  const names = people.map((p) => p.name)
  const remind = (text: string) => (
    <CopyButton what={t.shared.send.reminder} text={text} variant="default" />
  )
  switch (thing) {
    case "answer":
      return (
        toAnswer &&
        remind(
          buildAnswerReminder(t, {
            names,
            showName: space.name,
            when: format.when(toAnswer.startsAt, toAnswer.endsAt),
            link: chatLinks.rehearsals(space.id),
          })
        )
      )
    case "songs":
      return (
        <Button
          size="sm"
          nativeButton={false}
          render={
            <Link to={`/app/shows/${space.id}/lineup?todo=unassigned&cast=1`} />
          }
        >
          {t.common.chooseWhoPlays}
        </Button>
      )
    case "free":
      return (
        <div className="flex flex-wrap gap-2">
          {remind(
            buildAvailabilityReminder(t, {
              names,
              shows: [space.name],
              link: chatLinks.freeTime(),
            })
          )}
          <FillFreeTimeButton
            people={people}
            className="bg-background"
            aria-describedby={describedBy}
            fallbackFocus={() => heading.current}
          />
        </div>
      )
    case "parts":
      return people.length === 1 && people[0].partsOpen ? (
        <Button size="sm" onClick={() => chooseParts(people[0])}>
          {t.people.parts.choose}
        </Button>
      ) : (
        remind(buildPartsReminder(t, { names, link: chatLinks.parts() }))
      )
  }
}
