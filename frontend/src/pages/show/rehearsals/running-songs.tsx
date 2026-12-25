import { ChevronDown } from "lucide-react"
import { useId, useState } from "react"
import { Link } from "react-router-dom"

import { CoverThumb } from "@/components/shared/cover-thumb"
import { Button } from "@/components/ui/button"
import type { RehearsalDto, SongDto, SpaceMemberDto } from "@/contracts/api"
import { useFormat } from "@/hooks/use-format"
import { useCameFrom } from "@/hooks/use-way-back"
import { memberName } from "@/lib/names"
import { cn } from "@/lib/utils"
import { songTimes } from "@/pages/show/rehearsals/rehearsal-model"
import { useTexts } from "@/texts"

/** A time fits next to a name. A longer note stands with the answers. */
const SHORT_NOTE = 12

/**
 * The plan of the evening: which song is on by now, who is on each, and what they said unless they are coming. Songs
 * from longer ago are folded away, so that the current one is always near the top. The one before it stays, because
 * hardly any rehearsal keeps to its plan.
 */
export function RunningSongs({
  rehearsal: r,
  now,
  songById,
  memberById,
}: {
  rehearsal: RehearsalDto
  now: number
  songById: Map<string, SongDto>
  memberById: Map<string, SpaceMemberDto>
}) {
  const t = useTexts("show")
  const format = useFormat()
  const cameFrom = useCameFrom()
  const listId = useId()
  const [showEarlier, setShowEarlier] = useState(false)
  const time = (ms: number) => format.time(new Date(ms).toISOString())
  const times = songTimes(
    { start: Date.parse(r.startsAt), end: Date.parse(r.endsAt) },
    r.songIds.length
  )
  // The clock starts with the rehearsal, whatever the first time was rounded to.
  const current =
    now < Date.parse(r.startsAt)
      ? -1
      : times.findLastIndex(({ start }) => start <= now)

  const earlier = Math.max(0, current - 1)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-1">
      {earlier > 0 && (
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={showEarlier}
          aria-controls={listId}
          className="group -ml-3 justify-self-start text-muted-foreground aria-expanded:bg-transparent"
          onClick={() => setShowEarlier(!showEarlier)}
        >
          {t.rehearsals.now.earlier(earlier)}
          <ChevronDown
            className="transition-transform duration-(--duration-base) group-aria-expanded:rotate-180"
            aria-hidden="true"
          />
        </Button>
      )}
      <ol
        id={listId}
        aria-label={t.rehearsals.songs}
        className="-mx-3 grid gap-0.5"
      >
        {r.songIds.map((id, i) => {
          if (i < earlier && !showEarlier) return null
          const song = songById.get(id)
          const isNow = i === current
          return (
            <li
              key={id}
              aria-current={isNow || undefined}
              className={cn(
                "flex items-start gap-3 rounded-xl px-3 py-2",
                isNow && "my-1.5 ink-tint py-3.5"
              )}
            >
              {song && (
                <CoverThumb cover={song.cover} size={isNow ? "md" : "sm"} />
              )}
              <div className="min-w-0 flex-1">
                {isNow && (
                  <p className="text-sm font-semibold text-ink-text">
                    {t.rehearsals.now.song({
                      from: time(times[i].start),
                      to: time(times[i].end),
                      plan: (words) => (
                        <span className="font-normal text-foreground">
                          {words}
                        </span>
                      ),
                    })}
                  </p>
                )}
                <div className="flex items-baseline justify-between gap-3">
                  {song ? (
                    <Link
                      to={`/app/shows/${r.spaceId}/songs/${id}`}
                      state={cameFrom}
                      className={cn(
                        "min-w-0 font-semibold wrap-break-word hover:underline",
                        isNow && "text-xl leading-tight"
                      )}
                    >
                      {song.title}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">
                      {t.shared.removedSong}
                    </span>
                  )}
                  {!isNow && (
                    <span className="shrink-0 text-sm text-muted-foreground">
                      {t.rehearsals.now.planned({
                        time: time(times[i].start),
                        spoken: (words) => (
                          <span className="sr-only">{words}</span>
                        ),
                      })}
                    </span>
                  )}
                </div>
                {song && (
                  <Parts
                    song={song}
                    replies={r.replies}
                    memberById={memberById}
                    isNow={isNow}
                  />
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Parts({
  song,
  replies,
  memberById,
  isNow,
}: {
  song: SongDto
  replies: RehearsalDto["replies"]
  memberById: Map<string, SpaceMemberDto>
  isNow: boolean
}) {
  const t = useTexts("show")
  return (
    <ul
      className={
        isNow
          ? "mt-1.5 grid gap-1 text-lg leading-snug"
          : "flex flex-wrap gap-x-3 text-sm"
      }
    >
      {song.parts.map((part) => (
        <li key={part.id} className="min-w-0 text-pretty">
          <span className="text-muted-foreground">{part.name}: </span>
          {part.memberIds.length === 0 && (
            <span className="font-medium text-warning-text">
              {t.rehearsals.now.needsSomeone}
            </span>
          )}
          {part.memberIds.map((memberId, i) => (
            <span key={memberId}>
              {i > 0 && ", "}
              <Said
                name={memberName(t, memberById, memberId)}
                reply={replies.find((r) => r.memberId === memberId)}
              />
            </span>
          ))}
        </li>
      ))}
    </ul>
  )
}

function Said({
  name,
  reply,
}: {
  name: string
  reply?: RehearsalDto["replies"][number]
}) {
  const { said } = useTexts("show").rehearsals.now
  const mark = (className: string) => (words: string) => (
    <span className={className}>{words}</span>
  )
  switch (reply?.reply) {
    case "yes":
      return said.yes({ name })
    case "late":
      return said.late({
        name,
        note: reply.note.length <= SHORT_NOTE ? reply.note : "",
        mark: mark("font-medium text-warning-text"),
      })
    case "no":
      return said.no({ name, mark: mark("font-medium text-destructive-text") })
    default:
      return said.none({ name, mark: mark("text-muted-foreground") })
  }
}
