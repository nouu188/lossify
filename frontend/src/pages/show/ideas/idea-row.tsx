import { MoreHorizontal, Play, Trash2, X } from "lucide-react"
import { useLayoutEffect, useRef } from "react"

import { useSession } from "@/app/session/use-session"
import { PersonStack, type StackPerson } from "@/components/shared/person-stack"
import { RecordingFrame } from "@/components/shared/recording-frame"
import { SongRow } from "@/components/shared/song-row"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { LineupSection, SongDto } from "@/contracts/api"
import { parseRecording } from "@/contracts/links"
import { useFormat } from "@/hooks/use-format"
import { AddToLineup } from "@/pages/show/ideas/add-to-lineup"
import { LikeButton } from "@/pages/show/ideas/like-button"
import { useTexts } from "@/texts"

/** One suggested song: hear it, like it, and for show admins put it in the lineup. */
export function IdeaRow({
  song,
  people,
  sections,
  canManage,
  playing,
  onPlay,
  onDelete,
}: {
  song: SongDto
  /** Everyone in the show, by member id. */
  people: Map<string, StackPerson>
  sections: LineupSection[]
  canManage: boolean
  playing: boolean
  onPlay: (play: boolean) => void
  onDelete: () => void
}) {
  const t = useTexts("show")
  const { memberId } = useSession()
  const format = useFormat()
  const row = useRef<HTMLLIElement>(null)
  const focused = useRef(false)
  const isMine =
    song.proposedBy !== null && song.proposedBy.memberId === memberId
  const suggested = isMine
    ? t.ideas.suggestedByYou
    : t.ideas.suggestedBy({ name: song.proposedBy?.name ?? null })
  const recording = parseRecording(song.recordingUrl)
  const likedBy = song.takes.flatMap((take) =>
    take.liked ? (people.get(take.memberId) ?? []) : []
  )

  // A row leaves when its song joins the lineup or is deleted. Focus then goes to a neighbour, not to the page top.
  useLayoutEffect(() => {
    const element = row.current
    return () => {
      if (!focused.current) return
      const neighbour =
        element?.nextElementSibling ?? element?.previousElementSibling
      neighbour?.querySelector<HTMLElement>("a")?.focus()
    }
  }, [])

  return (
    // React's focus events also come up from the row's open menu, which renders elsewhere in the page.
    <li
      ref={row}
      onFocus={() => (focused.current = true)}
      onBlur={() => (focused.current = false)}
      className="py-1.5"
    >
      <div className="@2xl/ideas:flex @2xl/ideas:items-center @2xl/ideas:gap-4">
        <div className="relative min-w-0 flex-1">
          <SongRow
            to={`/app/shows/${song.spaceId}/songs/${song.id}`}
            cover={song.cover}
            keepCover={recording !== null}
            title={song.title}
            tone={song.tone ?? undefined}
            toneChange={song.toneChange}
            detail={
              <>
                {song.artist && (
                  <span className="block truncate">{song.artist}</span>
                )}
                <span className="block truncate @4xl/ideas:hidden">
                  {suggested}
                </span>
              </>
            }
            trailing={
              <>
                <div className="hidden w-56 px-2 text-sm text-muted-foreground @4xl/ideas:block">
                  <p className="truncate">{suggested}</p>
                  <p>{format.relative(song.createdAt)}</p>
                </div>
                <div className="flex flex-col items-center @max-[18rem]/ideas:flex-row-reverse @2xl/ideas:w-36 @2xl/ideas:flex-row-reverse @2xl/ideas:gap-1">
                  <LikeButton song={song} />
                  <PersonStack people={likedBy} max={3} />
                </div>
              </>
            }
          />
          {recording && (
            <button
              type="button"
              aria-label={
                playing
                  ? t.ideas.stop({ song: song.title })
                  : t.ideas.listen({ song: song.title })
              }
              aria-expanded={playing}
              onClick={() => onPlay(!playing)}
              className="group/play absolute top-1/2 left-0 grid size-13 -translate-y-1/2 place-items-end p-0.5 @max-[18rem]/ideas:top-2 @max-[18rem]/ideas:translate-y-0"
            >
              <span className="grid size-6 place-items-center rounded-full bg-background text-foreground shadow-sm transition-transform duration-(--duration-fast) group-hover/play:scale-110">
                {playing ? (
                  <X className="size-3.5" aria-hidden="true" />
                ) : (
                  <Play
                    className="size-3 translate-x-px fill-current"
                    aria-hidden="true"
                  />
                )}
              </span>
            </button>
          )}
        </div>
        {canManage ? (
          <div className="flex items-center gap-1 @max-2xl/ideas:pb-2 @max-2xl/ideas:pl-16 @max-[18rem]/ideas:pl-0">
            <AddToLineup song={song} sections={sections} />
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t.common.moreFor({ name: song.title })}
                    className="text-muted-foreground"
                  />
                }
              >
                <MoreHorizontal aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem variant="destructive" onClick={onDelete}>
                  <Trash2 aria-hidden="true" />
                  {t.ideas.delete}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : (
          // Kept empty on other people's ideas, so the hearts line up.
          <div className="@max-2xl/ideas:pl-13 @max-[18rem]/ideas:pl-0 @2xl/ideas:w-8">
            {isMine && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={t.ideas.deleteOwnOf({ song: song.title })}
                className="text-muted-foreground @2xl/ideas:size-8 @2xl/ideas:px-0"
                onClick={onDelete}
              >
                <Trash2 data-icon="inline-start" aria-hidden="true" />
                <span className="@2xl/ideas:hidden">{t.ideas.deleteOwn}</span>
              </Button>
            )}
          </div>
        )}
      </div>
      {playing && recording && (
        <div className="pt-2 pb-3 @2xl/ideas:pl-16">
          <RecordingFrame
            title={song.title}
            recording={recording}
            className="max-w-md"
          />
        </div>
      )}
    </li>
  )
}
