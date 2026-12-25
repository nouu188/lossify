import { Button } from "@/components/ui/button"
import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { memberName } from "@/lib/names"
import type { CastPeople } from "@/pages/song/edit/cast-picker"
import { useCast } from "@/pages/song/edit/use-cast"
import { Suggestions } from "@/pages/song/suggestions"
import { useTexts } from "@/texts"

/** Somebody gives a song away: who could take over each of their parts in it. One tap, and it has changed hands. */
export function ReplacePanel({
  song,
  person,
  onGiven,
  ...people
}: CastPeople & {
  song: SongDto
  person: SpaceMemberDto
  /** Called when nothing in the song is theirs anymore. */
  onGiven: () => void
}) {
  const t = useTexts("show")
  const words = t.lineup.cast
  const cast = useCast()
  const parts = song.parts.filter((p) => p.memberIds.includes(person.memberId))
  const given = () => {
    if (parts.length === 1) onGiven()
  }
  return (
    <div className="grid gap-5 pb-1">
      {parts.map((part, i) => {
        const staying = part.memberIds.filter((id) => id !== person.memberId)
        const give = (to: string[]) => {
          void cast(song, part, [...staying, ...to])
          given()
        }
        return (
          <div key={part.id}>
            {parts.length > 1 && (
              <h3 className="mb-1.5 text-sm text-muted-foreground">
                {part.name}
              </h3>
            )}
            {staying.length > 0 && (
              <p className="mb-2">
                {words.staying(
                  staying.map((id) => memberName(t, people.members, id))
                )}
              </p>
            )}
            <Suggestions
              song={song}
              part={part}
              instead={person}
              autoFocus={i === 0}
              onTap={(id) => give([id])}
              onChooseInList={given}
              onRemove={given}
              {...people}
            >
              <Button variant="ghost" onClick={() => give([])}>
                {words.nobody}
              </Button>
            </Suggestions>
          </div>
        )
      })}
    </div>
  )
}
