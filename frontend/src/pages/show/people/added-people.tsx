import { CopyButton } from "@/components/shared/copy-button"
import { MemberAvatar } from "@/components/shared/member-avatar"
import type { SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { chatLinks } from "@/lib/chat-links"
import { buildWelcome } from "@/lib/chat-messages"
import { useTexts } from "@/texts"

/** Who was just added, and one welcome for exactly them. */
export function AddedPeople({
  people,
  space,
}: {
  people: SpaceMemberDto[]
  space: Pick<SpaceDto, "name" | "eventAt">
}) {
  const t = useTexts()
  const format = useFormat()
  return (
    <div className="grid justify-items-start gap-4 pb-2">
      <CopyButton
        what={t.shared.send.welcome}
        size="default"
        text={buildWelcome(t, {
          names: people.map((p) => p.name),
          showName: space.name,
          day: format.dayOf(space.eventAt),
          link: chatLinks.me(),
        })}
      />
      <ul className="w-full">
        {people.map((p) => (
          <li key={p.memberId} className="flex items-center gap-3 py-1.5">
            <MemberAvatar name={p.name} avatarUrl={p.avatarUrl} size="sm" />
            <span className="min-w-0 font-medium break-words">{p.name}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
