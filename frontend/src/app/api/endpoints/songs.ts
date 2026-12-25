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
import { api } from "@/app/api/base-api"
import { spacesApi } from "@/app/api/endpoints/spaces"
import { withWaitingCasts } from "@/app/api/waiting-casts"
import type { AppDispatch, RootState } from "@/app/store"

type Lineup = LineupSection[]

/**
 * Applies a lineup change to the cached show. Returns null when the change is
 * invalid locally (LogicError); the server call still decides.
 */
function optimisticLineup(
  dispatch: AppDispatch,
  sid: string,
  change: (lineup: Lineup) => Lineup
) {
  try {
    return dispatch(
      spacesApi.util.updateQueryData("getSpace", sid, (draft) => {
        draft.lineup = change(draft.lineup)
      })
    )
  } catch {
    return null
  }
}

/**
 * Reads again when a read is still running: it may have started before the change, and its older answer
 * would put the old state back on screen. RTK Query waits for the running one first.
 */
const rereadIfRunning =
  (type: "Songs" | "Space", sid: string) =>
  (dispatch: AppDispatch, getState: () => RootState) => {
    const endpoint =
      type === "Songs"
        ? songsApi.endpoints.listSongs
        : spacesApi.endpoints.getSpace
    if (endpoint.select(sid)(getState()).isLoading)
      dispatch(api.util.invalidateTags([{ type, id: sid }]))
  }

/** Puts a song in the cached list, with the changes of its cast that are still being saved. */
export const showSong = (sid: string, song: SongDto) =>
  songsApi.util.updateQueryData("listSongs", sid, (list) => {
    const i = list.findIndex((s) => s.id === song.id)
    if (i >= 0) list[i] = withWaitingCasts(song)
  })

/** Puts the server's copies in the cached list, so open pages update without a refetch. */
export function setServerSongs(
  dispatch: AppDispatch,
  sid: string,
  songs: SongDto[]
) {
  for (const song of songs) dispatch(showSong(sid, song))
  dispatch(rereadIfRunning("Songs", sid))
}

function setServerLineup(dispatch: AppDispatch, sid: string, lineup: Lineup) {
  dispatch(
    spacesApi.util.updateQueryData("getSpace", sid, (draft) => {
      draft.lineup = lineup
    })
  )
  dispatch(rereadIfRunning("Space", sid))
}

interface Started<T> {
  dispatch: AppDispatch
  queryFulfilled: Promise<{ data: T }>
}

/** After a change that answers with the song. Failures are reported by the mutation hook. */
async function takeServerSong(
  { sid }: { sid: string },
  { dispatch, queryFulfilled }: Started<SongDto>
) {
  const result = await queryFulfilled.catch(() => null)
  if (result) setServerSongs(dispatch, sid, [result.data])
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
  if (result?.data.lineup) setServerLineup(dispatch, sid, result.data.lineup)
}

/** Shows a lineup change before the server answers, and takes it back when the server refuses. */
async function changeLineupAtOnce(
  sid: string,
  { dispatch, queryFulfilled }: Started<LineupResultDto>,
  change: (lineup: Lineup) => Lineup
) {
  const patch = optimisticLineup(dispatch, sid, change)
  try {
    setServerLineup(dispatch, sid, (await queryFulfilled).data.lineup)
  } catch {
    patch?.undo()
    dispatch(api.util.invalidateTags([{ type: "Space", id: sid }]))
  }
}

export const songsApi = api.injectEndpoints({
  endpoints: (build) => ({
    listSongs: build.query<SongDto[], string>({
      query: (sid) => ({ url: `spaces/${sid}/songs` }),
      transformResponse: (songs: SongDto[]) => songs.map(withWaitingCasts),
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
    updateMySong: build.mutation<
      SongDto,
      { sid: string; songId: string; memberId: string; body: UpdateMySongInput }
    >({
      query: ({ sid, songId, body }) => ({
        url: `spaces/${sid}/songs/${songId}/me`,
        method: "PATCH",
        body,
      }),
      async onQueryStarted(
        { sid, songId, memberId, body },
        { dispatch, queryFulfilled }
      ) {
        const patch = dispatch(
          songsApi.util.updateQueryData("listSongs", sid, (list) => {
            const song = list.find((s) => s.id === songId)
            if (!song) return
            const take = song.takes.find((t) => t.memberId === memberId)
            if (take) Object.assign(take, body)
            else
              song.takes.push({
                memberId,
                liked: false,
                readiness: null,
                tone: null,
                ...body,
              })
          })
        )
        try {
          setServerSongs(dispatch, sid, [(await queryFulfilled).data])
        } catch {
          patch.undo()
        }
      },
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
      query: ({ sid, songId, sectionId, index }) => ({
        url: `spaces/${sid}/songs/${songId}/finalize`,
        method: "POST",
        body: { sectionId, index },
      }),
      onQueryStarted: ({ sid, songId, sectionId, index }, started) =>
        changeLineupAtOnce(sid, started, (l) =>
          insertSong(l, songId, sectionId, index)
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
      query: ({ sid, songId }) => ({
        url: `spaces/${sid}/songs/${songId}/unfinalize`,
        method: "POST",
      }),
      onQueryStarted: ({ sid, songId }, started) =>
        changeLineupAtOnce(sid, started, (l) => removeSong(l, songId)),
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
      query: ({ sid, ...body }) => ({
        url: `spaces/${sid}/lineup/move`,
        method: "POST",
        body,
      }),
      onQueryStarted: ({ sid, songId, sectionId, index }, started) =>
        changeLineupAtOnce(sid, started, (l) =>
          moveSongInLineup(l, songId, sectionId, index)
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
