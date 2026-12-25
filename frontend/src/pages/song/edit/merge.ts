import type { UpdateSongInput } from "@/contracts/api"
import { sameName } from "@/contracts/logic"
import { mergePeople } from "@/lib/merge-people"

type Part = UpdateSongInput["parts"][number]

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function mergeParts(before: Part[], mine: Part[], theirs: Part[]): Part[] {
  const byId = (parts: Part[], id: string | undefined) =>
    id ? parts.find((p) => p.id === id) : undefined
  const added = theirs.filter((part) => !byId(before, part.id))
  const merged = mine.flatMap((part) => {
    const old = byId(before, part.id)
    if (!old) {
      const twin = added.find((p) => sameName(p.name, part.name))
      return [
        twin
          ? {
              ...twin,
              memberIds: mergePeople([], part.memberIds, twin.memberIds),
            }
          : part,
      ]
    }
    const now = byId(theirs, part.id)
    // They removed it: it stays away, unless I was working on it.
    if (!now) return same(part, old) ? [] : [part]
    const name = part.name === old.name ? now.name : part.name
    return [
      {
        ...now,
        name,
        memberIds: mergePeople(old.memberIds, part.memberIds, now.memberIds),
      },
    ]
  })
  return [...merged, ...added.filter((part) => !byId(merged, part.id))]
}

/** What I changed since `before`, put on top of the version someone else saved in the meantime. */
export function mergeSong(
  before: UpdateSongInput,
  mine: UpdateSongInput,
  theirs: UpdateSongInput
): UpdateSongInput {
  const changed = Object.entries(mine).filter(
    ([field, value]) => !same(value, before[field as keyof UpdateSongInput])
  )
  return {
    ...theirs,
    ...Object.fromEntries(changed),
    version: theirs.version,
    parts: mergeParts(before.parts, mine.parts, theirs.parts),
  }
}
