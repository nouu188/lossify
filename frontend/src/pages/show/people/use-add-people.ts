import {
  spacesApi,
  useAddSpaceMembersMutation,
  useTakeBackSpaceMembersMutation,
} from "@/app/api/endpoints/spaces"
import { useAppDispatch } from "@/app/hooks"
import type { SpaceDto, SpaceMemberDto } from "@/contracts/api"
import { notify } from "@/lib/notify"
import { useTexts } from "@/texts"

/** Puts people in a show, and takes exactly those out again. */
export function useAddPeople({
  id: sid,
  name: showName,
}: Pick<SpaceDto, "id" | "name">) {
  const words = useTexts("show").people.add
  /** Who, and where: what each of the messages is about. */
  const about = (people: SpaceMemberDto[]) => ({
    names: people.map((p) => p.name),
    show: showName,
  })
  const dispatch = useAppDispatch()
  const [addMembers, { isLoading: isAdding }] = useAddSpaceMembersMutation()
  const [takeBackMembers] = useTakeBackSpaceMembersMutation()

  /** Answers with whoever is new: nobody when somebody else was faster. */
  const add = async (memberIds: string[]): Promise<SpaceMemberDto[]> =>
    (await addMembers({ sid, body: { memberIds } }).unwrap()).added

  /** They go from the list at once. */
  const takeBack = async (people: SpaceMemberDto[]) => {
    const memberIds = people.map((p) => p.memberId)
    const shown = dispatch(
      spacesApi.util.updateQueryData("listSpaceMembers", sid, (list) =>
        list.filter((p) => !memberIds.includes(p.memberId))
      )
    )
    try {
      const { takenBackIds } = await takeBackMembers({
        sid,
        body: { memberIds },
      }).unwrap()
      const staying = people.filter((p) => !takenBackIds.includes(p.memberId))
      if (staying.length > 0)
        notify.success(
          words.stillIn(about(staying)),
          words.stillInWhy(staying.length)
        )
    } catch (error) {
      shown.undo()
      notify.failed(error, words.undoFailed(about(people)), {
        retry: () => void takeBack(people),
      })
    }
  }

  const offerUndo = (people: SpaceMemberDto[], onUndone?: () => void) => {
    if (people.length === 0) return
    notify.undo(words.done(about(people)), () => {
      onUndone?.()
      void takeBack(people)
    })
  }

  return { add, takeBack, offerUndo, isAdding }
}
