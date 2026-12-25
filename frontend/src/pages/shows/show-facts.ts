import type { SpaceSummaryDto } from "@/contracts/api"
import type { Texts } from "@/texts"

/** "12 songs, about 48 min". */
export function lineupFact(
  t: Texts,
  {
    lineupCount: songs,
    lineupSeconds,
    lineupEstimated: estimated,
  }: Pick<SpaceSummaryDto, "lineupCount" | "lineupSeconds" | "lineupEstimated">
): string {
  if (songs === 0) return t.shows.noSongs
  const minutes = Math.round(lineupSeconds / 60)
  return t.shows.lineup({ songs, minutes, estimated })
}

/** The caller's part in the show. */
export function myFact(
  t: Texts,
  { mySongCount, myRole }: Pick<SpaceSummaryDto, "mySongCount" | "myRole">
): string {
  const { mine } = t.shows
  if (mySongCount > 0) return mine.songs(mySongCount)
  return myRole ? mine.noSongs : mine.notInIt
}

/** The same once the show is over. Nobody has to read that they were not on a song. */
export const myPastFact = (
  t: Texts,
  { mySongCount }: Pick<SpaceSummaryDto, "mySongCount">
): string | null => (mySongCount > 0 ? t.shows.mine.past(mySongCount) : null)
