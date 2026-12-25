import type { BackstageDto } from "@/contracts/api"
import { api } from "@/app/api/base-api"

interface PictureRef {
  sid: string
  id: string
}

const pathOf = ({ sid, id }: PictureRef) => `spaces/${sid}/backstage/${id}`

/** The address of a picture that the server has. `small`: for lists. */
export const backstageFile = (ref: PictureRef, size: "picture" | "small") =>
  `/api/${pathOf(ref)}/${size}`
/** All pictures of a show in one file, for its admins. The browser saves it, nothing opens. */
export const backstageZip = (sid: string) => `/api/spaces/${sid}/backstage/zip`

const pictureOf = (_result: unknown, _error: unknown, { sid }: PictureRef) => [
  "Home" as const,
  { type: "Backstage" as const, id: sid },
]

/**
 * What is missing here is sending a picture and taking back one that may still be on its way: they go through
 * features/backstage/queue.ts, because the bytes would stay in the actions of the store.
 */
const backstageApi = api.injectEndpoints({
  endpoints: (build) => ({
    getBackstage: build.query<BackstageDto, string>({
      query: (sid) => ({ url: `spaces/${sid}/backstage` }),
      providesTags: (_result, _error, sid) => [{ type: "Backstage", id: sid }],
    }),
    keepBackstage: build.mutation<void, PictureRef & { isKept: boolean }>({
      query: ({ isKept, ...ref }) => ({
        url: `${pathOf(ref)}/keep`,
        method: "POST",
        body: { isKept },
      }),
      invalidatesTags: pictureOf,
    }),
    deleteBackstage: build.mutation<void, PictureRef>({
      query: (ref) => ({ url: pathOf(ref), method: "DELETE" }),
      invalidatesTags: pictureOf,
    }),
    /** For a quarter of an hour, and only for whoever deleted it. */
    restoreBackstage: build.mutation<void, PictureRef>({
      query: (ref) => ({ url: `${pathOf(ref)}/restore`, method: "POST" }),
      invalidatesTags: pictureOf,
    }),
  }),
})

export const {
  useGetBackstageQuery,
  useLazyGetBackstageQuery,
  useKeepBackstageMutation,
  useDeleteBackstageMutation,
  useRestoreBackstageMutation,
} = backstageApi
