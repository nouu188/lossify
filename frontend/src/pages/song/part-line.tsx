import { UserRoundPen } from "lucide-react"
import { useEffect, useLayoutEffect, useRef, type MouseEvent } from "react"
import { Link } from "react-router-dom"

import { MemberAvatar } from "@/components/shared/member-avatar"
import { ReadinessMark } from "@/components/shared/readiness"
import { Button } from "@/components/ui/button"
import type { SongDto, SongPart } from "@/contracts/api"
import { memberName } from "@/lib/names"
import { arrive, leave, type Leaving } from "@/lib/slide-into-place"
import { cn } from "@/lib/utils"
import { CastPicker, type CastPeople } from "@/pages/song/edit/cast-picker"
import { useCast } from "@/pages/song/edit/use-cast"
import { focusNextPlace } from "@/pages/song/focus-next-place"
import { Suggestions } from "@/pages/song/suggestions"
import { useTexts, type Texts } from "@/texts"

/**
 * One place in a song: who is on this part. While nobody is, the people who could be, one tap away. After a tap the
 * name moves into the line and the keyboard goes on to the next empty place, see `focusNextPlace`. Goes into a <dl>,
 * which has the columns, so that the one with the parts is as wide as its longest word.
 */
export function PartLine({
  song,
  part,
  canManage,
  inSheet = false,
  showSong = false,
  autoFocus = false,
  isOver = false,
  ...people
}: CastPeople & {
  song: SongDto
  part: SongPart
  canManage: boolean
  /** In a sheet the empty places are the task. Whoever has a place already is only a name there. */
  inSheet?: boolean
  /** Names the song too, for lists about several songs. */
  showSong?: boolean
  /** Starts here: the first name of an empty place has the focus. */
  autoFocus?: boolean
  /** The show has been played: an empty place asks for nobody anymore, and nobody has to be ready. */
  isOver?: boolean
}) {
  const t = useTexts("show")
  const cast = useCast()
  const line = useRef<HTMLDivElement>(null)
  const pills = useRef<HTMLDivElement>(null)
  /** Set from the moment somebody is chosen here until the name is on the page. */
  const choice = useRef<{ pill?: { id: string; leaving: Leaving | null } }>(
    null
  )
  const isEmpty = part.memberIds.length === 0
  const isOpen = canManage && isEmpty && !isOver

  /** Set from the moment the part is removed: what stands beside the line, to go on from there without it. */
  const neighbour = useRef<HTMLElement>(null)
  const goesAway = () => {
    const { nextElementSibling, previousElementSibling, parentElement } =
      line.current ?? {}
    neighbour.current = (nextElementSibling ??
      previousElementSibling ??
      parentElement ??
      null) as HTMLElement | null
  }
  useEffect(
    () => () => {
      const from = neighbour.current
      // The list of people gives the focus back as it closes, and there is no button left for it.
      if (from) setTimeout(() => focusNextPlace(from))
    },
    []
  )

  const choose = (id: string, event: MouseEvent<HTMLElement>) => {
    if (!line.current || !pills.current) return
    choice.current = {
      pill: {
        id,
        leaving: leave(line.current, event.currentTarget, pills.current),
      },
    }
    void cast(song, part, [id])
  }
  useLayoutEffect(() => {
    if (isOpen || !choice.current || !line.current) return
    const { pill } = choice.current
    choice.current = null
    const name =
      pill && line.current.querySelector(`[data-person="${pill.id}"]`)
    if (name && pill.leaving) arrive(line.current, name, pill.leaving)
    focusNextPlace(line.current)
  }, [isOpen])

  return (
    <div
      ref={line}
      className={cn(
        "relative grid min-h-13 grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2",
        // In a sheet every line is words only, so they share one baseline.
        inSheet ? "items-baseline" : "items-start",
        !showSong && "@xs:col-span-full @xs:grid-cols-subgrid"
      )}
    >
      <dt
        className={cn(
          "text-sm wrap-anywhere text-muted-foreground",
          !inSheet && "pt-2",
          (isOpen || showSong) && "col-span-full",
          !showSong && "@max-xs:col-span-2"
        )}
      >
        {showSong
          ? t.song.cast.partOf({
              part: part.name,
              song: (
                <span className="font-medium text-foreground">
                  {song.title}
                </span>
              ),
            })
          : part.name}
      </dt>
      {isOpen ? (
        <dd className="col-span-full pt-1.5 pb-1">
          <Suggestions
            ref={pills}
            song={song}
            part={part}
            autoFocus={autoFocus}
            onTap={choose}
            onChooseInList={() => {
              choice.current = {}
            }}
            onRemove={goesAway}
            {...people}
          />
        </dd>
      ) : (
        <dd
          className={cn(
            "min-w-0",
            inSheet ? "font-medium wrap-anywhere" : "grid gap-2 pt-1.5"
          )}
        >
          {isEmpty &&
            (isOver ? (
              <span className="text-muted-foreground">
                {t.song.cast.nobodyWas}
              </span>
            ) : (
              <span className="font-medium text-warning-text">
                {t.music.needsSomeone}
              </span>
            ))}
          {part.memberIds.map((id, i) =>
            inSheet ? (
              <span key={id}>
                <span data-person={id} className="inline-block">
                  {nameOf(t, id, people)}
                  {i < part.memberIds.length - 1 && ","}
                </span>{" "}
              </span>
            ) : (
              <span
                key={id}
                data-person={id}
                className="flex min-w-0 items-center gap-2.5"
              >
                <Person id={id} spaceId={song.spaceId} {...people} />
                {!isOver && (
                  <ReadinessMark
                    value={
                      song.takes.find((take) => take.memberId === id)
                        ?.readiness ?? null
                    }
                  />
                )}
              </span>
            )
          )}
        </dd>
      )}
      {canManage && !isOpen && (
        <dd>
          <CastPicker
            song={song}
            part={part}
            onRemove={goesAway}
            trigger={
              <Button
                variant="ghost"
                size={inSheet ? "sm" : "icon-sm"}
                aria-label={t.song.cast.change({
                  part: part.name,
                  song: showSong ? song.title : null,
                })}
                className={cn(
                  inSheet ? "-mr-3" : "mt-0.5 pointer-coarse:size-11"
                )}
              />
            }
            {...people}
          >
            {inSheet ? t.common.change : <UserRoundPen aria-hidden="true" />}
          </CastPicker>
        </dd>
      )}
    </div>
  )
}

const nameOf = (t: Texts, id: string, { members, meId }: CastPeople) =>
  `${memberName(t, members, id)}${id === meId ? ` ${t.common.you}` : ""}`

/** Who is on a part. The name leads to everything about them in the show. */
function Person({
  id,
  spaceId,
  ...people
}: CastPeople & { id: string; spaceId: string }) {
  const t = useTexts()
  const person = people.members.find((m) => m.memberId === id)
  const face = (
    <>
      <MemberAvatar
        name={person?.name ?? "?"}
        avatarUrl={person?.avatarUrl}
        size="sm"
        className="@max-[12rem]:hidden"
      />
      <span className="min-w-0 font-medium wrap-anywhere">
        {nameOf(t, id, people)}
      </span>
    </>
  )
  if (!person)
    return (
      <span className="flex min-w-0 flex-1 items-center gap-2.5">{face}</span>
    )
  return (
    <span className="flex min-w-0 flex-1">
      <Link
        to={`/app/shows/${spaceId}/people?person=${id}`}
        className="flex min-w-0 items-center gap-2.5 underline-offset-4 hover:underline pointer-coarse:-my-1 pointer-coarse:min-h-11"
      >
        {face}
      </Link>
    </span>
  )
}
