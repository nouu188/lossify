import type { SongDto } from "@/contracts/api"

export type IdeaSort = "liked" | "newest"

export const likesOf = (song: Pick<SongDto, "takes">) =>
  song.takes.filter((take) => take.liked).length

const newestFirst = (a: SongDto, b: SongDto) =>
  b.createdAt.localeCompare(a.createdAt)

/**
 * `likes` holds the counts as they were when each idea came on screen, not the live ones: a tap on a heart
 * must not move the row away from under the finger.
 */
export function sortIdeas(
  ideas: SongDto[],
  sort: IdeaSort,
  likes: Record<string, number>
): SongDto[] {
  return [...ideas].sort((a, b) =>
    sort === "liked"
      ? (likes[b.id] ?? 0) - (likes[a.id] ?? 0) || newestFirst(a, b)
      : newestFirst(a, b)
  )
}

const SORT_KEY = "Lossify.ideas.sort"

/** The order this person chose last, on this device. */
export function readIdeaSort(): IdeaSort {
  try {
    return window.localStorage.getItem(SORT_KEY) === "newest"
      ? "newest"
      : "liked"
  } catch {
    return "liked"
  }
}

export function rememberIdeaSort(sort: IdeaSort): void {
  try {
    window.localStorage.setItem(SORT_KEY, sort)
  } catch {
    // Storage blocked: the choice lasts until the page is closed.
  }
}
