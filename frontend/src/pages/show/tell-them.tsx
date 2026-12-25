import { CopyButton } from "@/components/shared/copy-button"
import { MemberAvatar } from "@/components/shared/member-avatar"
import type { SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { chatLinks } from "@/lib/chat-links"
import { buildCastMessage } from "@/lib/chat-messages"
import { sendLabel } from "@/lib/send-message"
import type { Takeover } from "@/pages/show/takeovers"
import { useTexts } from "@/texts"

/** Everybody who is new on a part, each with a text about it, and one text for all of them. */
export function TellThem({
  takeovers,
  members,
  space,
}: {
  takeovers: Takeover[]
  members: SpaceMemberDto[]
  space: Pick<SpaceDto, "id" | "name">
}) {
  const t = useTexts("show")
  const { send } = t.shared
  const people = takeovers.flatMap(({ memberId, songs }) => {
    const person = members.find((m) => m.memberId === memberId)
    return person
      ? [
          {
            ...person,
            songs: songs.map((s) => ({ ...s.song, parts: s.parts })),
          },
        ]
      : []
  })
  const textFor = (some: typeof people) =>
    buildCastMessage(t, {
      people: some,
      showName: space.name,
      link: chatLinks.mySongs(space.id),
    })
  return (
    <>
      {people.length > 1 && (
        <CopyButton
          what={send.messageForAll(people.length)}
          text={textFor(people)}
          className="mt-1 mb-2"
        />
      )}
      <ul className="divide-y divide-border/60">
        {people.map((person) => (
          <li
            key={person.memberId}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2"
          >
            <MemberAvatar
              name={person.name}
              avatarUrl={person.avatarUrl}
              size="sm"
            />
            <div className="min-w-32 flex-1 break-words">
              <p className="font-medium">{person.name}</p>
              <p className="text-sm text-pretty text-muted-foreground">
                {t.show.newParts(person.songs)}
              </p>
            </div>
            <CopyButton
              what={send.message}
              aria-label={sendLabel(send.messageFor(person))}
              text={textFor([person])}
            />
          </li>
        ))}
      </ul>
    </>
  )
}
