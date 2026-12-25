import { lazy, Suspense, useState, type RefObject } from "react"
import { Link } from "react-router-dom"

import { useListSongsQuery } from "@/app/api/endpoints/songs"
import { useSession } from "@/app/session/use-session"
import { CopyButton } from "@/components/shared/copy-button"
import { ReadinessMark } from "@/components/shared/readiness"
import { SongRow } from "@/components/shared/song-row"
import { QueryState } from "@/components/states/query-state"
import { Button } from "@/components/ui/button"
import type { SongDto, SpaceMemberDto } from "@/contracts/api"
import { lineupSongIds, needsPeople } from "@/contracts/logic"
import { chatLinks } from "@/lib/chat-links"
import { buildCastMessage } from "@/lib/chat-messages"
import type { PeopleContext } from "@/pages/show/people/people-context"
import {
  inIdeas,
  inLineup,
  type PersonSong,
} from "@/pages/show/people/people-model"
import { PersonSection } from "@/pages/show/people/person-section"
import { useFocusAfterRemoval } from "@/hooks/use-focus-after-removal"
import { newOnParts, takeovers } from "@/pages/show/takeovers"
import { TellThem } from "@/pages/show/tell-them"
import { useTexts } from "@/texts"

const CastDialog = lazy(async () => ({
  default: (await import("@/pages/show/lineup/cast-dialog")).CastDialog,
}))

/** The songs one person is on and how far they are with each. Show admins change who plays them right here. */
export function PersonSongs({
  person,
  songs,
  context: { space, people, meId, isOver },
  nameButton,
}: {
  person: SpaceMemberDto
  /** Null while loading. */
  songs: PersonSong[] | null
  context: PeopleContext
  nameButton: RefObject<HTMLElement | null>
}) {
  const t = useTexts("show")
  const words = t.people.songs
  const { memberId, name } = person
  const { canManage } = space
  const query = useListSongsQuery(space.id)
  const { parts: clubParts } = useSession()
  /** The song they give away. */
  const [changing, setChanging] = useState<string>()
  /** The songs that were opened for that, as they were before. */
  const [before, setBefore] = useState<SongDto[]>([])
  const newPeople = takeovers(
    newOnParts(
      before.map((song) => song.id),
      before,
      query.data ?? []
    )
  ).filter((p) => p.memberId !== meId && p.memberId !== memberId)
  // The song goes from their list together with the sheet that was opened from it.
  useFocusAfterRemoval((songs?.length ?? 0) + (changing ? 1 : 0), nameButton)

  const lineup = songs && inLineup(songs)
  const ideas = songs ? inIdeas(songs) : []
  const list = (entries: PersonSong[]) => (
    <ul className="-mx-2">
      {entries.map(({ song, parts }) => (
        <li key={song.id} className="rounded-lg px-2 hover:bg-muted">
          <SongRow
            to={`/app/shows/${space.id}/songs/${song.id}`}
            cover={song.cover}
            title={song.title}
            detail={
              <>
                {!isOver && (
                  <>
                    <ReadinessMark
                      showLabel
                      // Its words stand on the same line as the parts.
                      className="align-bottom"
                      value={
                        song.takes.find((t) => t.memberId === memberId)
                          ?.readiness ?? null
                      }
                    />
                    {", "}
                  </>
                )}
                {parts.join(", ")}
              </>
            }
            trailing={
              canManage && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="-mr-2"
                  aria-label={words.change({ song: song.title })}
                  onClick={() => {
                    setChanging(song.id)
                    if (!before.some((s) => s.id === song.id))
                      setBefore([...before, song])
                  }}
                >
                  {t.common.change}
                </Button>
              )
            }
          />
        </li>
      ))}
    </ul>
  )

  return (
    <PersonSection title={words.title}>
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        hasData={lineup !== null}
        what={words.what}
        onRetry={() => void query.refetch()}
      >
        {lineup && lineup.length > 0 ? (
          <>
            {list(lineup)}
            {canManage && !isOver && memberId !== meId && (
              <CopyButton
                what={t.shared.send.songs}
                className="mt-2"
                text={buildCastMessage(t, {
                  people: [
                    {
                      name,
                      songs: lineup.map(({ song, parts }) => ({
                        ...song,
                        parts,
                      })),
                    },
                  ],
                  showName: space.name,
                  link: chatLinks.mySongs(space.id),
                })}
              />
            )}
          </>
        ) : isOver ? (
          <p className="text-muted-foreground">{words.none}</p>
        ) : (
          <NoSongs
            isMe={memberId === meId}
            open={
              canManage
                ? openPlaces(lineupSongIds(space.lineup), query.data)
                : 0
            }
            to={`/app/shows/${space.id}/lineup?todo=unassigned`}
          />
        )}
        {ideas.length > 0 && (
          <>
            <h4 className="mt-3 text-sm font-semibold text-muted-foreground">
              {words.ideas}
            </h4>
            {list(ideas)}
          </>
        )}
      </QueryState>
      {canManage && newPeople.length > 0 && (
        <section className="mt-4 rounded-xl bg-muted p-4">
          <h4 className="font-semibold">{t.people.tellThem}</h4>
          <TellThem takeovers={newPeople} members={people} space={space} />
        </section>
      )}
      {changing && query.data && (
        <Suspense>
          <CastDialog
            casting={{ songIds: [changing], instead: person }}
            space={space}
            songs={query.data}
            members={people}
            clubParts={clubParts}
            meId={meId}
            fallbackFocus={() => nameButton.current}
            onClose={() => setChanging(undefined)}
          />
        </Suspense>
      )}
    </PersonSection>
  )
}

/** How many songs of the lineup still need somebody. */
const openPlaces = (
  lineup: string[],
  songs: PersonSong["song"][] | undefined
) => songs?.filter((s) => lineup.includes(s.id) && needsPeople(s.parts)).length

function NoSongs({
  isMe,
  open = 0,
  to,
}: {
  isMe: boolean
  open?: number
  to: string
}) {
  const words = useTexts("show").people.songs
  return (
    <p className="text-pretty">
      {isMe ? words.noneYetForMe : words.noneYet}{" "}
      {open > 0 && (
        <Link
          to={to}
          className="font-semibold text-ink-text underline underline-offset-4"
        >
          {words.needPeople(open)}
        </Link>
      )}
    </p>
  )
}
