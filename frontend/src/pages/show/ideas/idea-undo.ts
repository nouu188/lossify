import type { TextsOf } from "@/texts/packs"

/**
 * Copy for "Return to Ideas". Undo only puts the song back in the lineup, so the toast says
 * how many rehearsals lost the song: those memberships are not restored.
 */
export const returnedToIdeasMessage = (
  t: TextsOf<"show">,
  title: string,
  removedFromRehearsals: number
): string =>
  removedFromRehearsals > 0
    ? t.ideas.returnedFrom({ title, rehearsals: removedFromRehearsals })
    : t.ideas.returned({ title })
