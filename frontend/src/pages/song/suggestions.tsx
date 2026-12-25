import type { MouseEvent, ReactNode, Ref } from "react"

import { MemberAvatar } from "@/components/shared/member-avatar"
import { Button } from "@/components/ui/button"
import type { SongDto, SongPart } from "@/contracts/api"
import { canPlayPart } from "@/contracts/logic"
import { isSecondClick } from "@/lib/second-click"
import { CastPicker, type CastPeople } from "@/pages/song/edit/cast-picker"
import { suggestPeople } from "@/pages/song/edit/rank-people"
import { useTexts } from "@/texts"

/** Up to three people who can play a part, those on the fewest songs first, and the way to everybody else. */
export function Suggestions({
  ref,
  song,
  part,
  instead,
  autoFocus,
  onTap,
  onChooseInList,
  onRemove,
  children,
  ...people
}: CastPeople & {
  ref?: Ref<HTMLDivElement>
  song: SongDto
  part: SongPart
  /** Who gives the part away. Missing: nobody is on it. */
  instead?: { memberId: string; name: string }
  /** Starts here: the first name has the focus. */
  autoFocus: boolean
  onTap: (id: string, event: MouseEvent<HTMLElement>) => void
  /** Called just before a choice from the whole list is saved. */
  onChooseInList: () => void
  /** Called just before the part is removed from the song, which the list offers too. */
  onRemove?: () => void
  /** More to choose from. */
  children?: ReactNode
}) {
  const words = useTexts("show").song.cast
  const { members, songs } = people
  const first = suggestPeople({
    members,
    part: part.name,
    songParts: song.parts,
    songs,
  })
  const anybody = members.some(
    (m) =>
      m.memberId !== instead?.memberId && canPlayPart(m.capabilities, part.name)
  )
  const place = { part: part.name, another: instead !== undefined }
  return (
    <>
      {first.length === 0 && members.length > 0 && (
        <p className="pb-2 text-pretty">
          {anybody ? words.allInSong(place) : words.nobodyPlays(place)}
        </p>
      )}
      <div
        ref={ref}
        data-place=""
        role="group"
        aria-label={words.choose({
          part: part.name,
          song: song.title,
          instead: instead?.name ?? null,
        })}
        className="flex flex-wrap gap-2"
      >
        {first.map((person, i) => (
          <Button
            key={person.memberId}
            variant="outline"
            aria-label={words.person(person)}
            autoFocus={autoFocus && i === 0}
            onClick={(event) => {
              if (!isSecondClick(event)) onTap(person.memberId, event)
            }}
            className="h-auto min-h-10 max-w-full py-1 pl-2 text-left whitespace-normal has-data-[slot=avatar]:pl-2"
          >
            <MemberAvatar
              name={person.name}
              avatarUrl={
                members.find((m) => m.memberId === person.memberId)?.avatarUrl
              }
              size="sm"
            />
            <span className="min-w-0 wrap-anywhere">
              {person.name}{" "}
              <span className="font-normal text-muted-foreground">
                {words.songs(person.songs)}
              </span>
            </span>
          </Button>
        ))}
        <CastPicker
          song={song}
          part={part}
          instead={instead?.memberId}
          onChoose={onChooseInList}
          onRemove={onRemove}
          trigger={
            <Button
              variant={first.length > 0 ? "ghost" : "outline"}
              autoFocus={autoFocus && first.length === 0}
            />
          }
          {...people}
        >
          {first.length > 0 ? words.someoneElse : words.someone}
        </CastPicker>
        {children}
      </div>
    </>
  )
}
