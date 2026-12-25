import { Link } from "react-router-dom"

import { useSession } from "@/app/session/use-session"
import { CoverThumb } from "@/components/shared/cover-thumb"
import type { RehearsalDto, SongDto } from "@/contracts/api"
import { partsOfMember } from "@/contracts/logic"
import { useCameFrom } from "@/hooks/use-way-back"
import { cn } from "@/lib/utils"
import { useTexts } from "@/texts"
import { unbroken } from "@/texts/say"

/** What is rehearsed, in run order. The caller's own songs stand out and name their part. */
export function RehearsalSongs({
  rehearsal: r,
  songById,
  className,
}: {
  rehearsal: RehearsalDto
  songById: Map<string, SongDto>
  className?: string
}) {
  const t = useTexts("show")
  const { memberId } = useSession()
  const cameFrom = useCameFrom()
  if (r.fullCast)
    return (
      <p className={cn("font-semibold", className)}>{t.rehearsals.wholeCast}</p>
    )

  return (
    <ol
      aria-label={t.rehearsals.songs}
      className={cn(
        "flex flex-wrap gap-x-5 @xl:flex-col @xl:flex-nowrap pointer-fine:gap-y-1",
        className
      )}
    >
      {r.songIds.map((id) => {
        const song = songById.get(id)
        if (!song)
          return (
            <li key={id} className="py-0.5 text-muted-foreground">
              {t.shared.removedSong}
            </li>
          )
        const myParts = memberId ? partsOfMember(song.parts, memberId) : []
        return (
          <li key={id} className="max-w-full min-w-0">
            <Link
              to={`/app/shows/${r.spaceId}/songs/${id}`}
              state={cameFrom}
              className="group flex min-w-0 items-center gap-2 rounded-sm py-0.5 pointer-coarse:min-h-11"
            >
              <CoverThumb cover={song.cover} size="xs" />
              <span className="min-w-0 wrap-break-word group-hover:underline">
                <span
                  className={
                    myParts.length > 0
                      ? "font-semibold"
                      : "text-muted-foreground"
                  }
                >
                  {song.title}
                </span>
                {myParts.length > 0 && (
                  <span className="text-muted-foreground">
                    {" "}
                    {myParts.map(unbroken).join(", ")}
                  </span>
                )}
              </span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
