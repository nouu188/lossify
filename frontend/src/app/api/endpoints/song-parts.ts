import { afterParts, setServerSongs, songsApi } from "@/app/api/endpoints/songs"
import type {
  RemovePartsInput,
  RemovePartsResultDto,
  SongDto,
  UndoInput,
} from "@/contracts/api"

/** Parts of several songs, all of them or none. For one song there is `useRemovePart`. Comes with the question before it. */
const songPartsApi = songsApi.injectEndpoints({
  endpoints: (build) => ({
    removeParts: build.mutation<
      RemovePartsResultDto,
      { sid: string; body: RemovePartsInput }
    >({
      query: ({ sid, body }) => ({
        url: `spaces/${sid}/parts/remove`,
        method: "POST",
        body,
      }),
      async onQueryStarted({ sid }, { dispatch, queryFulfilled }) {
        const result = await queryFulfilled.catch(() => null)
        if (result) setServerSongs(dispatch, sid, result.data.songs)
      },
      invalidatesTags: afterParts,
    }),
    /** Undoes removeParts. */
    restoreParts: build.mutation<SongDto[], { sid: string } & UndoInput>({
      query: ({ sid, undoId }) => ({
        url: `spaces/${sid}/parts/restore`,
        method: "POST",
        body: { undoId },
      }),
      async onQueryStarted({ sid }, { dispatch, queryFulfilled }) {
        const result = await queryFulfilled.catch(() => null)
        if (result) setServerSongs(dispatch, sid, result.data)
      },
      invalidatesTags: afterParts,
    }),
  }),
})

export const { useRemovePartsMutation, useRestorePartsMutation } = songPartsApi
