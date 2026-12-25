import type {
  DecidePictureInput,
  EditSortInput,
  HidePictureInput,
  NextPortionInput,
  SaveSortInput,
  SortDto,
  SortListDto,
  SortNamesDto,
  SortNextDto,
  SortSavedDto,
  StartSortInput,
} from "@/contracts/api"
import type { SortList } from "@/contracts/constants"
import { api } from "@/app/api/base-api"

const url = (sid: string, path = "") => `spaces/${sid}/pictures/sort${path}`

/** When the reader's own answers were last stored, by show. */
const sortedAt = new Map<string, number>()

/** Numbers from before that are not worth showing: they would jump to the new ones a moment later. */
export const sortedSince = (sid: string): number => sortedAt.get(sid) ?? 0

const sortOf = (
  _result: unknown,
  _error: unknown,
  { sid }: { sid: string }
) => [{ type: "PictureSort" as const, id: sid }]

/** Sorting the pictures of a show together. */
export const pictureSortApi = api.injectEndpoints({
  endpoints: (build) => ({
    /**
     * Where it stands: only numbers, so every live event may ask for it again. The tab of the pictures looks into the folders
     * too ("visit", the server decides whether that is due); Home and the list of shows never do.
     */
    getSort: build.query<SortDto, { sid: string; look?: "visit" }>({
      query: ({ sid, look }) => ({ url: url(sid), params: { look } }),
      providesTags: sortOf,
    }),
    /** "Try again". What the look finds comes with a live event. */
    lookAgain: build.mutation<SortDto, { sid: string }>({
      query: ({ sid }) => ({ url: url(sid), params: { look: "again" } }),
      invalidatesTags: sortOf,
    }),
    startSort: build.mutation<SortDto, { sid: string; body: StartSortInput }>({
      query: ({ sid, body }) => ({ url: url(sid), method: "POST", body }),
      invalidatesTags: sortOf,
    }),
    editSort: build.mutation<SortDto, { sid: string; body: EditSortInput }>({
      query: ({ sid, body }) => ({ url: url(sid), method: "PATCH", body }),
      invalidatesTags: sortOf,
    }),
    /** With every answer. It cannot be undone. */
    removeSort: build.mutation<void, { sid: string }>({
      query: ({ sid }) => ({ url: url(sid), method: "DELETE" }),
      invalidatesTags: sortOf,
    }),
    /** No tag, so that nothing moves under the reader: it loads when a list opens and when they ask for more. */
    getSortList: build.query<SortListDto, { sid: string; only: SortList }>({
      query: ({ sid, only }) => ({
        url: url(sid, "/pictures"),
        params: { only },
      }),
    }),
    /** Reads the folders in Google Drive again. Only for somebody who presses for it. */
    getSortNames: build.query<SortNamesDto, { sid: string; only: SortList }>({
      query: ({ sid, only }) => ({ url: url(sid, "/names"), params: { only } }),
    }),
    /** An admin moves one picture into another list. */
    decidePicture: build.mutation<
      void,
      { sid: string; body: DecidePictureInput }
    >({
      query: ({ sid, body }) => ({
        url: url(sid, "/decide"),
        method: "POST",
        body,
      }),
      invalidatesTags: sortOf,
    }),
    nextPortion: build.mutation<
      SortNextDto,
      { sid: string; body: NextPortionInput }
    >({
      query: ({ sid, body }) => ({
        url: url(sid, "/next"),
        method: "POST",
        body,
      }),
    }),
    /** `isLeaving`: the page is going away, and the browser sends this all the same. */
    savePortion: build.mutation<
      SortSavedDto,
      { sid: string; id: string; body: SaveSortInput; isLeaving?: boolean }
    >({
      query: ({ sid, id, body, isLeaving }) => ({
        url: url(sid, `/portions/${id}`),
        method: "PUT",
        body,
        keepalive: isLeaving,
      }),
      async onQueryStarted({ sid }, { queryFulfilled }) {
        if (await queryFulfilled.catch(() => null))
          sortedAt.set(sid, Date.now())
      },
      // No page with these numbers is open meanwhile: it costs nothing, and the next one that opens asks again.
      invalidatesTags: sortOf,
    }),
    /** One picture out of every album and list of the show, or back. Also without a sorting. */
    hidePicture: build.mutation<void, { sid: string; body: HidePictureInput }>({
      query: ({ sid, body }) => ({
        url: `spaces/${sid}/pictures/hide`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_result, _error, { sid }) => [
        { type: "Pictures", id: sid },
        { type: "PictureSort", id: sid },
      ],
    }),
  }),
})

export const {
  useGetSortQuery,
  useLookAgainMutation,
  useStartSortMutation,
  useEditSortMutation,
  useRemoveSortMutation,
  useGetSortListQuery,
  useLazyGetSortNamesQuery,
  useDecidePictureMutation,
  useNextPortionMutation,
  useSavePortionMutation,
  useHidePictureMutation,
} = pictureSortApi
