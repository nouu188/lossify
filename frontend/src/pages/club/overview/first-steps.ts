import type { ClubOverviewDto, SpaceSummaryDto } from "@/contracts/api"
import type { TextsOf } from "@/texts/packs"

export interface FirstStep {
  kind: "invite" | "show" | "songs"
  title: string
  done: boolean
  /** Done: what there is now. Open: what it takes, or what has to come first. */
  text: string
  /** Missing while an earlier step has to be done first. */
  action?: { label: string; to: string }
}

/**
 * What a new club does first. Each step is read from the club itself, so it ticks itself off, also when somebody else
 * did it. null: nothing left to show, or not for this person: only club admins can take these steps.
 */
export function firstSteps(
  t: TextsOf<"club">,
  {
    scope,
    joined,
    invited,
  }: Pick<ClubOverviewDto, "scope" | "joined" | "invited">,
  /** Also the shows that are over. */
  shows: Pick<SpaceSummaryDto, "id" | "name" | "lineupCount">[]
): FirstStep[] | null {
  if (scope !== "club") return null
  const { invite, show: create, songs } = t.overview.steps
  const show = shows.find((s) => s.lineupCount > 0) ?? shows[0]
  const steps: FirstStep[] = [
    {
      kind: "invite",
      title: invite.title,
      done: joined + invited > 1,
      text:
        joined > 1
          ? invite.joined(joined)
          : invited > 0
            ? invite.invited(invited)
            : invite.open,
      action: { label: t.common.invitePeople, to: "/app/club/people#invite" },
    },
    {
      kind: "show",
      title: create.title,
      done: show !== undefined,
      text: show ? create.done(show) : create.open,
      action: { label: t.common.newShow, to: "/app/shows?new=1" },
    },
    {
      kind: "songs",
      title: songs.title,
      done: show !== undefined && show.lineupCount > 0,
      text: show ? songs.open : songs.later,
      action: show && {
        label: t.needs.lineup.action,
        to: `/app/shows/${show.id}/lineup`,
      },
    },
  ]
  return steps.every((step) => step.done) ? null : steps
}
