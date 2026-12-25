import type {
  AddPicturesInput,
  FolderViewDto,
  PictureAlbumDto,
  PicturesChangedDto,
  RemovePictureInput,
  RenameAlbumInput,
  ShowPicturesDto,
} from "@/contracts/api"
import { api } from "@/app/api/base-api"

interface AlbumRef {
  sid: string
  albumId: string
}

const picturesOf = (
  _result: unknown,
  _error: unknown,
  { sid }: { sid: string }
) => [
  { type: "Pictures" as const, id: sid },
  // Its albums can be the ones that are being sorted.
  { type: "PictureSort" as const, id: sid },
]

export const picturesApi = api.injectEndpoints({
  endpoints: (build) => ({
    listPictures: build.query<ShowPicturesDto, string>({
      query: (sid) => ({ url: `spaces/${sid}/pictures` }),
      providesTags: (_result, _error, sid) => [{ type: "Pictures", id: sid }],
    }),
    /**
     * What is in a folder. No tag: with one, every reconnect would ask Google again for each album on the page.
     * `resourceKey` is not sent, the server knows it. With another one the same folder may open, so it is asked anew.
     */
    getAlbumFiles: build.query<
      FolderViewDto,
      AlbumRef & { resourceKey: string | null }
    >({
      query: ({ sid, albumId }) => ({
        url: `spaces/${sid}/pictures/${albumId}/files`,
      }),
      // "google" says only that nobody can ask at the moment, perhaps because of another club's folder. Whoever looks at
      // the pictures keeps them.
      merge: (seen, now) =>
        seen.show === "pictures" && now.show === "google" ? seen : now,
    }),
    addPictures: build.mutation<
      PicturesChangedDto,
      { sid: string; body: AddPicturesInput }
    >({
      query: ({ sid, body }) => ({
        url: `spaces/${sid}/pictures`,
        method: "POST",
        body,
      }),
      invalidatesTags: picturesOf,
    }),
    renameAlbum: build.mutation<
      PictureAlbumDto,
      AlbumRef & { body: RenameAlbumInput }
    >({
      query: ({ sid, albumId, body }) => ({
        url: `spaces/${sid}/pictures/${albumId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: picturesOf,
    }),
    removeAlbum: build.mutation<PicturesChangedDto, AlbumRef>({
      query: ({ sid, albumId }) => ({
        url: `spaces/${sid}/pictures/${albumId}`,
        method: "DELETE",
      }),
      invalidatesTags: picturesOf,
    }),
    /** One picture of an album of single pictures. */
    removePicture: build.mutation<
      PicturesChangedDto,
      AlbumRef & RemovePictureInput
    >({
      query: ({ sid, albumId, driveId }) => ({
        url: `spaces/${sid}/pictures/${albumId}/remove`,
        method: "POST",
        body: { driveId },
      }),
      invalidatesTags: picturesOf,
    }),
    /** Undoes adding or removing. `undoId` comes from its answer and works for a quarter of an hour. */
    undoPictures: build.mutation<void, { sid: string; undoId: string }>({
      query: ({ sid, undoId }) => ({
        url: `spaces/${sid}/pictures/undo`,
        method: "POST",
        body: { undoId },
      }),
      invalidatesTags: picturesOf,
    }),
  }),
})

export const {
  useListPicturesQuery,
  useGetAlbumFilesQuery,
  useAddPicturesMutation,
  useRenameAlbumMutation,
  useRemoveAlbumMutation,
  useRemovePictureMutation,
  useUndoPicturesMutation,
} = picturesApi
