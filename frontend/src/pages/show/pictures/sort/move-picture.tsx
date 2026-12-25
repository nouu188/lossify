import { useDecidePictureMutation } from "@/app/api/endpoints/picture-sort"
import { useAppDispatch } from "@/app/hooks"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  SORT_LISTS,
  type SortChoice,
  type SortList,
} from "@/contracts/constants"
import { notify } from "@/lib/notify"
import { setAnswer } from "@/pages/show/pictures/shown-pictures"
import { ANSWER_OF, LIST_OF } from "@/pages/show/pictures/sort/sort-lists"
import { useTexts } from "@/texts"

/** In which list a picture is, for show admins. Their word wins over that of whoever sorted it. */
export function MovePicture({
  spaceId,
  driveId,
  answer,
  onMoved,
}: {
  spaceId: string
  driveId: string
  answer: SortChoice
  onMoved: () => void
}) {
  const { sort } = useTexts("pictures")
  const words = sort.full
  const dispatch = useAppDispatch()
  const [decide] = useDecidePictureMutation()

  const save = async (to: SortChoice, from: SortChoice): Promise<boolean> => {
    dispatch(setAnswer(spaceId, driveId, to))
    try {
      await decide({ sid: spaceId, body: { driveId, answer: to } }).unwrap()
      onMoved()
      return true
    } catch (error) {
      dispatch(setAnswer(spaceId, driveId, from))
      notify.failed(error, words.notMoved, { retry: () => void save(to, from) })
      return false
    }
  }
  const move = async (to: SortList) => {
    if (await save(ANSWER_OF[to], answer))
      notify.undo(words.moved[to], () => void save(answer, ANSWER_OF[to]))
  }

  return (
    <ToggleGroup
      aria-label={words.move}
      variant="segmented"
      spacing={1}
      className="mx-auto"
      // The focus stays with the picture, and the arrow keys go on turning.
      onMouseDown={(event) => event.preventDefault()}
      value={[LIST_OF[answer]]}
      onValueChange={([to]) => to && void move(to as SortList)}
    >
      {SORT_LISTS.map((list) => (
        <ToggleGroupItem
          key={list}
          value={list}
          // In px: with large text the three stand one below the other, and the picture needs the room.
          className="h-auto min-h-[40px] py-1 max-[23rem]:px-2 pointer-coarse:min-h-[44px]"
        >
          {words.lists[list]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
