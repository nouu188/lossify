import { pictureSortApi } from "@/app/api/endpoints/picture-sort"
import { picturesApi } from "@/app/api/endpoints/pictures"
import type { AppDispatch, RootState } from "@/app/store"
import type { SortChoice } from "@/contracts/constants"

// Folders and the lists of sorted pictures are not asked for again when something changes, so that nothing moves under
// whoever looks at them. What this reader changes in them is changed here.

type Step = (dispatch: AppDispatch, getState: () => RootState) => void

const listsOf = (state: RootState, spaceId: string) =>
  pictureSortApi.util
    .selectCachedArgsForQuery(state, "getSortList")
    .filter(({ sid }) => sid === spaceId)
const foldersOf = (state: RootState, spaceId: string) =>
  picturesApi.util
    .selectCachedArgsForQuery(state, "getAlbumFiles")
    .filter(({ sid }) => sid === spaceId)

/** Out of everything that is on the page. */
export const dropPicture =
  (spaceId: string, driveId: string): Step =>
  (dispatch, getState) => {
    const isOther = (one: { driveId: string }) => one.driveId !== driveId
    for (const args of listsOf(getState(), spaceId))
      dispatch(
        pictureSortApi.util.updateQueryData("getSortList", args, (list) => {
          list.pictures = list.pictures.filter(isOther)
        })
      )
    for (const args of foldersOf(getState(), spaceId))
      dispatch(
        picturesApi.util.updateQueryData("getAlbumFiles", args, (folder) => {
          if (folder.show === "pictures")
            folder.files = folder.files.filter(isOther)
        })
      )
  }

/** It stays in the list that is open, also when it belongs into another one now: `loadLists` moves it. */
export const setAnswer =
  (spaceId: string, driveId: string, answer: SortChoice): Step =>
  (dispatch, getState) => {
    for (const args of listsOf(getState(), spaceId))
      dispatch(
        pictureSortApi.util.updateQueryData("getSortList", args, (list) => {
          const picture = list.pictures.find((one) => one.driveId === driveId)
          if (picture) picture.answer = answer
        })
      )
  }

const again = { forceRefetch: true, subscribe: false }

export const loadLists =
  (spaceId: string): Step =>
  (dispatch, getState) => {
    for (const args of listsOf(getState(), spaceId))
      void dispatch(pictureSortApi.endpoints.getSortList.initiate(args, again))
  }
/** `albumIds`: only those. Left out: all of them. */
export const loadFolders =
  (spaceId: string, albumIds?: readonly string[]): Step =>
  (dispatch, getState) => {
    for (const args of foldersOf(getState(), spaceId))
      if (!albumIds || albumIds.includes(args.albumId))
        void dispatch(picturesApi.endpoints.getAlbumFiles.initiate(args, again))
  }
/** After something came back that nobody here knows any more. */
export const loadPictures =
  (spaceId: string): Step =>
  (dispatch) => {
    dispatch(loadLists(spaceId))
    dispatch(loadFolders(spaceId))
  }
