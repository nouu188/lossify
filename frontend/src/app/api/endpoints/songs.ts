import type {
  CreateSongInput,
  CreateSongResultDto,
  DeleteSongResultDto,
  FinalizeSongInput,
  LineupResultDto,
  LineupSection,
  MoveSongInput,
  SectionNameInput,
  SetCuesInput,
  SongDto,
  SongSearchDto,
  SongTakeDto,
  TrackDto,
  UpdateMySongInput,
  UpdateSongInput,
  MoveSectionInput,
} from "@/contracts/api"
import {
  insertSong,
  moveSong as moveSongInLineup,
  removeSong,
} from "@/contracts/logic"
import { api, type ApiError } from "@/app/api/base-api"
import { lineups, spacesApi } from "@/app/api/endpoints/spaces"
import { withWaitingCasts } from "@/app/api/waiting-casts"
import { waitingLines } from "@/app/api/waiting-lines"
import type { AppDispatch, RootState } from "@/app/store"

type Lineup = LineupSection[]

/**
 * Reads again when a read is still running: it may have started before the change, and its older answer
 * would put the old state back on screen. RTK Query waits for the running one first.
 */
const rereadIfRunning =
  (sid: string) => (dispatch: AppDispatch, getState: () => RootState) => {
    if (songsApi.endpoints.listSongs.select(sid)(getState()).isLoading)
      dispatch(api.util.invalidateTags([{ type: "Songs", id: sid }]))
  }

/** What the reader said about a song, by song: on the screen before the server has it. */
const myTakes = waitingLines<SongTakeDto>()

const takeOf = (song: SongDto, memberId: string): SongTakeDto =>
  song.takes.find((take) => take.memberId === memberId) ?? {
    memberId,
    liked: false,
    readiness: null,
    tone: null,
  }

const withTake = (song: SongDto, take: SongTakeDto): SongDto => ({
  ...song,
  takes: song.takes.some(({ memberId }) => memberId === take.memberId)
    ? song.takes.map((t) => (t.memberId === take.memberId ? take : t))
    : [...song.takes, take],
})

/**
 * What to show for a song: with everything on top that is still on its way to the server. `askedAt`: when the server was
 * asked for it. A copy from here (null) says nothing new about the reader's own answers.
 */
function withWaiting(sent: SongDto, askedAt: number | null = null): SongDto {
  const song = withWaitingCasts(sent)
  const mine = myTakes.known(song.id)
  if (!mine) return song
  const take = takeOf(song, mine.memberId)
  const shown = myTakes.shown(song.id, take, askedAt)
  return shown === take ? song : withTake(song, shown)
}

/** Puts a song in the cached list, with what is still being saved. */
export const showSong = (sid: string, song: SongDto, askedAt?: number | null) =>
  songsApi.util.updateQueryData("listSongs", sid, (list) => {
    const i = list.findIndex((s) => s.id === song.id)
    if (i >= 0) list[i] = withWaiting(song, askedAt)
  })

/** Puts the server's copies in the cached list, so open pages update without a refetch. */
export function setServerSongs(
  dispatch: AppDispatch,
  sid: string,
  songs: SongDto[],
  askedAt?: number | null
) {
  for (const song of songs) dispatch(showSong(sid, song, askedAt))
  dispatch(rereadIfRunning(sid))
}

const showLineup = (sid: string, lineup: Lineup) =>
  spacesApi.util.updateQueryData("getSpace", sid, (draft) => {
    draft.lineup = lineup
  })

interface Started<T> {
  dispatch: AppDispatch
  queryFulfilled: Promise<{ data: T; meta?: { askedAt: number } }>
}

/** After a change that answers with the song. Failures are reported by the mutation hook. */
async function takeServerSong(
  { sid }: { sid: string },
  { dispatch, queryFulfilled }: Started<SongDto>
) {
  const result = await queryFulfilled.catch(() => null)
  if (result) setServerSongs(dispatch, sid, [result.data], result.meta?.askedAt)
}

/** Who plays decides who is needed at a rehearsal and what has to be brought. */
export const afterParts = (
  _result: unknown,
  _error: unknown,
  { sid }: { sid: string }
) => [
  "Home" as const,
  { type: "Rehearsals" as const, id: sid },
  { type: "RehearsalPolls" as const, id: sid },
  { type: "Gear" as const, id: sid },
]

/** After a change that answers with the whole lineup. Failures are reported by the mutation hook. */
async function takeServerLineup(
  { sid }: { sid: string },
  { dispatch, queryFulfilled }: Started<{ lineup?: Lineup }>
) {
  const result = await queryFulfilled.catch(() => null)
  if (result?.data.lineup)
    dispatch(showLineup(sid, lineups.confirmed(sid, result.data.lineup)))
}

type Sent<T> = { data: T } | { error: ApiError }

/**
 * Shows a lineup change before the server answers, and takes it back when the server refuses. A change that does not
 * fit what is here is sent all the same: the server decides.
 */
async function changeLineup(
  sid: string,
  dispatch: AppDispatch,
  getState: () => unknown,
  change: (lineup: Lineup) => Lineup,
  send: () => PromiseLike<Sent<LineupResultDto>>
): Promise<Sent<LineupResultDto>> {
  const now = spacesApi.endpoints.getSpace.select(sid)(getState() as RootState)
    .data?.lineup
  if (!now) return send()
  const answer = await lineups.change(sid, {
    now,
    change,
    send,
    savedIn: (sent) => ("data" in sent ? sent.data.lineup : undefined),
    show: (lineup) => void dispatch(showLineup(sid, lineup)),
  })
  if ("error" in answer)
    dispatch(api.util.invalidateTags([{ type: "Space", id: sid }]))
  return answer
}

interface MySongChange {
  sid: string
  songId: string
  memberId: string
  body: UpdateMySongInput
}

/** The same for what the reader says about a song. */
async function changeMySong(
  { sid, songId, memberId, body }: MySongChange,
  dispatch: AppDispatch,
  getState: () => unknown,
  send: () => PromiseLike<Sent<SongDto>>
): Promise<Sent<SongDto>> {
  const songHere = () =>
    songsApi.endpoints.listSongs
      .select(sid)(getState() as RootState)
      .data?.find((song) => song.id === songId)
  const song = songHere()
  if (!song) return send()
  const answer = await myTakes.change(songId, {
    now: takeOf(song, memberId),
    change: (take) => ({ ...take, ...body }),
    send,
    savedIn: (sent) =>
      "data" in sent ? takeOf(sent.data, memberId) : undefined,
    show: (take) => {
      const here = songHere()
      if (here) dispatch(showSong(sid, withTake(here, take)))
    },
  })
  if ("data" in answer) setServerSongs(dispatch, sid, [answer.data])
  return answer
}

export const songsApi = api.injectEndpoints({
  endpoints: (build) => ({
    listSongs: build.query<SongDto[], string>({
      query: (sid) => ({ url: `spaces/${sid}/songs` }),
      transformResponse: (songs: SongDto[], meta) =>
        songs.map((song) => withWaiting(song, meta?.askedAt)),
      providesTags: (_result, _error, sid) => [{ type: "Songs", id: sid }],
    }),
    createSong: build.mutation<
      CreateSongResultDto,
      { sid: string; body: CreateSongInput }
    >({
      query: ({ sid, body }) => ({
        url: `spaces/${sid}/songs`,
        method: "POST",
        body,
      }),
      onQueryStarted: takeServerLineup,
      invalidatesTags: (_result, _error, { sid }) => [
        { type: "Songs", id: sid },
        { type: "Gear", id: sid },
        "SpaceList",
        "Home",
      ],
    }),
    updateSong: build.mutation<
      SongDto,
      { sid: string; songId: string; body: UpdateSongInput }
    >({
      query: ({ sid, songId, body }) => ({
        url: `spaces/${sid}/songs/${songId}`,
        method: "PUT",
        body,
      }),
      onQueryStarted: takeServerSong,
      invalidatesTags: afterParts,
    }),
    /** Like, readiness and own key: saved on tap, shown at once. */
    updateMySong: build.mutation<SongDto, MySongChange>({
      queryFn: (change, { dispatch, getState }, _extra, ask) =>
        changeMySong(
          change,
          dispatch,
          getState,
          () =>
            ask({
              url: `spaces/${change.sid}/songs/${change.songId}/me`,
              method: "PATCH",
              body: change.body,
            }) as PromiseLike<Sent<SongDto>>
        ),
      invalidatesTags: ["Home"],
    }),
    setCues: build.mutation<
      SongDto,
      { sid: string; songId: string; body: SetCuesInput }
    >({
      query: ({ sid, songId, body }) => ({
        url: `spaces/${sid}/songs/${songId}/cues`,
        method: "PUT",
        body,
      }),
      onQueryStarted: takeServerSong,
    }),
    /** Club songs from past shows plus the public catalogue. */
    searchSongs: build.query<
      SongSearchDto,
      { wid: string; q: string; scope?: "club" }
    >({
      query: ({ wid, q, scope }) => ({
        url: `workspaces/${wid}/songs/search`,
        params: { q, scope },
      }),
      keepUnusedDataFor: 600,
    }),
    /** Title, artist and length behind a pasted YouTube, SoundCloud or Spotify link. */
    lookupSong: build.query<TrackDto, { wid: string; url: string }>({
      query: ({ wid, url }) => ({
        url: `workspaces/${wid}/songs/lookup`,
        params: { url },
      }),
      keepUnusedDataFor: 600,
    }),
    deleteSong: build.mutation<
      DeleteSongResultDto,
      { sid: string; songId: string }
    >({
      query: ({ sid, songId }) => ({
        url: `spaces/${sid}/songs/${songId}`,
        method: "DELETE",
      }),
      onQueryStarted: takeServerLineup,
      invalidatesTags: (_result, _error, { sid }) => [
        { type: "Songs", id: sid },
        { type: "Rehearsals", id: sid },
        { type: "RehearsalPolls", id: sid },
        { type: "Gear", id: sid },
        "SpaceList",
        "Home",
      ],
    }),
    /** Undoes deleteSong: the song comes back as an idea, with everything that people had on it. */
    restoreSong: build.mutation<
      SongDto,
      { sid: string; songId: string; undoId: string }
    >({
      query: ({ sid, songId, undoId }) => ({
        url: `spaces/${sid}/songs/${songId}/restore`,
        method: "POST",
        body: { undoId },
      }),
      invalidatesTags: (_result, _error, { sid }) => [
        { type: "Songs", id: sid },
        "SpaceList",
        "Home",
      ],
    }),
    finalizeSong: build.mutation<
      LineupResultDto,
      { sid: string; songId: string } & FinalizeSongInput
    >({
      queryFn: (
        { sid, songId, sectionId, index },
        { dispatch, getState },
        _extra,
        ask
      ) =>
        changeLineup(
          sid,
          dispatch,
          getState,
          (lineup) => insertSong(lineup, songId, sectionId, index),
          () =>
            ask({
              url: `spaces/${sid}/songs/${songId}/finalize`,
              method: "POST",
              body: { sectionId, index },
            }) as PromiseLike<Sent<LineupResultDto>>
        ),
      invalidatesTags: (_result, _error, { sid }) => [
        "Home",
        "SpaceList",
        { type: "Gear", id: sid },
      ],
    }),
    unfinalizeSong: build.mutation<
      LineupResultDto,
      { sid: string; songId: string }
    >({
      queryFn: ({ sid, songId }, { dispatch, getState }, _extra, ask) =>
        changeLineup(
          sid,
          dispatch,
          getState,
          (lineup) => removeSong(lineup, songId),
          () =>
            ask({
              url: `spaces/${sid}/songs/${songId}/unfinalize`,
              method: "POST",
            }) as PromiseLike<Sent<LineupResultDto>>
        ),
      invalidatesTags: (_result, _error, { sid }) => [
        "Home",
        "SpaceList",
        { type: "Rehearsals", id: sid },
        { type: "RehearsalPolls", id: sid },
        { type: "Gear", id: sid },
      ],
    }),
    /** Optimistic: the song is in its new place before the server answers. */
    moveSong: build.mutation<LineupResultDto, { sid: string } & MoveSongInput>({
      queryFn: ({ sid, ...body }, { dispatch, getState }, _extra, ask) =>
        changeLineup(
          sid,
          dispatch,
          getState,
          (lineup) =>
            moveSongInLineup(lineup, body.songId, body.sectionId, body.index),
          () =>
            ask({
              url: `spaces/${sid}/lineup/move`,
              method: "POST",
              body,
            }) as PromiseLike<Sent<LineupResultDto>>
        ),
      invalidatesTags: ["Home", "SpaceList"],
    }),
    // Section operations are not optimistic: the server result replaces the lineup.
    createSection: build.mutation<
      LineupResultDto,
      { sid: string; body: SectionNameInput }
    >({
      query: ({ sid, body }) => ({
        url: `spaces/${sid}/sections`,
        method: "POST",
        body,
      }),
      onQueryStarted: takeServerLineup,
      invalidatesTags: ["Home"],
    }),
    renameSection: build.mutation<
      LineupResultDto,
      { sid: string; sectionId: string; body: SectionNameInput }
    >({
      query: ({ sid, sectionId, body }) => ({
        url: `spaces/${sid}/sections/${sectionId}`,
        method: "PATCH",
        body,
      }),
      onQueryStarted: takeServerLineup,
    }),
    moveSection: build.mutation<
      LineupResultDto,
      { sid: string; sectionId: string; body: MoveSectionInput }
    >({
      query: ({ sid, sectionId, body }) => ({
        url: `spaces/${sid}/sections/${sectionId}/move`,
        method: "POST",
        body,
      }),
      onQueryStarted: takeServerLineup,
    }),
    deleteSection: build.mutation<
      LineupResultDto,
      { sid: string; sectionId: string }
    >({
      query: ({ sid, sectionId }) => ({
        url: `spaces/${sid}/sections/${sectionId}`,
        method: "DELETE",
      }),
      onQueryStarted: takeServerLineup,
    }),
  }),
})

export const {
  useListSongsQuery,
  useLazyListSongsQuery,
  useCreateSongMutation,
  useUpdateSongMutation,
  useUpdateMySongMutation,
  useSetCuesMutation,
  useSearchSongsQuery,
  useLazyLookupSongQuery,
  useDeleteSongMutation,
  useRestoreSongMutation,
  useFinalizeSongMutation,
  useUnfinalizeSongMutation,
  useMoveSongMutation,
  useCreateSectionMutation,
  useRenameSectionMutation,
  useMoveSectionMutation,
  useDeleteSectionMutation,
} = songsApi
