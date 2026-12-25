import type { PictureSortDto } from "@/contracts/api"
import type { SortChoice, SortList } from "@/contracts/constants"
import { useMediaQuery } from "@/hooks/use-media-query"
import { FIRST } from "@/pages/show/pictures/album-section"

/** What a list shows on the overview. The albums stand under it: on a phone two rows are enough. */
export const useFirstSorted = () =>
  useMediaQuery("(width < 40rem)") ? 6 : FIRST

/** How many are in each list. The best ones are also chosen ones. */
export const sizeOf = (
  { seen, chosen, best }: PictureSortDto,
  list: SortList
): number => ({ chosen, best, skipped: seen - chosen })[list]

/** What brings a picture into a list. */
export const ANSWER_OF: Record<SortList, SortChoice> = {
  chosen: "choose",
  best: "best",
  skipped: "skip",
}
/** The one list that says the most about it. */
export const LIST_OF: Record<SortChoice, SortList> = {
  choose: "chosen",
  best: "best",
  skip: "skipped",
}
