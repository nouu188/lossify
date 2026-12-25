import type { RehearsalDto, SongDto } from "@/contracts/api"
import type { TextsOf } from "@/texts/packs"

/** How many songs are named before the rest is only counted. */
const NAMED = 2

/**
 * What falls apart in the music: the parts of these songs that lose their last person because everybody on them said
 * they can't come. One sentence for each song. It informs and never blocks.
 */
export function withoutThem(
  t: TextsOf<"show">,
  replies: Pick<RehearsalDto["replies"][number], "memberId" | "reply">[],
  songs: Pick<SongDto, "title" | "parts">[],
  nameOf: (memberId: string) => string
): string[] {
  const away = new Set(
    replies.filter((r) => r.reply === "no").map((r) => r.memberId)
  )
  return songs.flatMap(({ title, parts }) => {
    const lost = parts.filter(
      ({ memberIds }) =>
        memberIds.length > 0 && memberIds.every((id) => away.has(id))
    )
    if (lost.length === 0) return []
    const who = [...new Set(lost.flatMap((part) => part.memberIds))]
    return t.rehearsals.warnings.without({
      names: who.map(nameOf),
      parts: lost.map((part) => part.name),
      song: title,
    })
  })
}

/** The first two songs, "And 2 more songs lose a part." for the rest. */
export function inShort(t: TextsOf<"show">, sentences: string[]): string[] {
  const rest = sentences.length - NAMED
  if (rest <= 0) return sentences
  return [...sentences.slice(0, NAMED), t.rehearsals.warnings.withoutMore(rest)]
}
