import { songsApi } from "@/app/api/endpoints/songs"
import {
  spacesApi,
  useRemoveSpaceMemberMutation,
  useRestoreSpaceMemberMutation,
} from "@/app/api/endpoints/spaces"
import { useAppDispatch } from "@/app/hooks"
import type { SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { stripMemberFromParts } from "@/contracts/logic"
import { notify } from "@/lib/notify"
import { isBecause, mayWorkLater, problemMessage } from "@/lib/problem"
import {
  forgetRemoval,
  rememberRemoval,
} from "@/pages/show/people/recent-removals"
import { backText } from "@/pages/show/people/removal"
import { useTexts } from "@/texts"
import type { TextsOf } from "@/texts/packs"

type Person = Pick<SpaceMemberDto, "memberId" | "name">

export const undoFailure = (
  { people: { remove } }: TextsOf<"show">,
  error: unknown,
  name: string
) =>
  isBecause(error, "too-late-to-undo")
    ? remove.undoTooLate
    : problemMessage(error, remove.undoFailed({ name }))

/** Somebody else was faster. True when it was that, and it has been said. */
export function sayAlreadyGone(
  { people }: TextsOf<"show">,
  error: unknown,
  name: string
): boolean {
  if (!isBecause(error, "person/not-here")) return false
  notify.success(people.remove.alreadyGone({ name }))
  return true
}

/** Takes somebody out of a show, and brings them back with everything they had in it. Both refuse with the error. */
export function useRemoval({ id: sid, name: showName }: SpaceDto) {
  const t = useTexts("show")
  const dispatch = useAppDispatch()
  const [removeMember, { isLoading: isRemoving }] =
    useRemoveSpaceMemberMutation()
  const [restoreMember, { isLoading: isRestoring }] =
    useRestoreSpaceMemberMutation()

  /** Answers with what undoes it. */
  const remove = async ({ memberId }: Person): Promise<string | null> => {
    const songs = dispatch(
      (_, getState) => songsApi.endpoints.listSongs.select(sid)(getState()).data
    )
    const { undoId } = await removeMember({ sid, memberId }).unwrap()
    if (undoId) rememberRemoval(sid, { memberId }, undoId, songs ?? [])
    // Empty at once, before the lists are loaded again: nobody should see them offered for their own place.
    dispatch(
      spacesApi.util.updateQueryData("listSpaceMembers", sid, (people) =>
        people.filter((p) => p.memberId !== memberId)
      )
    )
    dispatch(
      songsApi.util.updateQueryData("listSongs", sid, (songs) => {
        for (const song of songs)
          song.parts = stripMemberFromParts(song.parts, memberId).parts
      })
    )
    return undoId
  }

  const bringBack = async ({ memberId, name }: Person, undoId: string) => {
    const result = await restoreMember({ sid, memberId, undoId }).unwrap()
    forgetRemoval(sid, memberId)
    const { title, description } = backText(t, name, showName, result)
    notify.success(title, description)
  }

  const offerUndo = (person: Person, undoId: string | null) => {
    const { name } = person
    const said = t.people.remove.removed({ name, show: showName })
    if (!undoId) return notify.success(said)
    const undo = () =>
      void bringBack(person, undoId).catch((error: unknown) =>
        notify.error(
          undoFailure(t, error, name),
          mayWorkLater(error) ? { retry: undo } : undefined
        )
      )
    notify.undo(said, undo)
  }

  return { remove, bringBack, offerUndo, isRemoving, isRestoring }
}
