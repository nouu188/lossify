import type { OverviewClashDto, PersonRefDto } from '../../contracts/api';

export interface CalledRehearsal {
  id: string;
  spaceId: string;
  startsAt: Date;
  endsAt: Date;
  /** Member ids. */
  called: string[];
}

/**
 * Rehearsals at the same time that need the same people. In each pair the one that calls fewer people should move,
 * and it is listed once: against the rehearsal it shares most people with.
 */
export function findClashes(
  /** Soonest first. */
  rehearsals: CalledRehearsal[],
  refs: (memberIds: string[]) => PersonRefDto[],
): OverviewClashDto[] {
  const clashes = new Map<string, OverviewClashDto>();
  rehearsals.forEach((first, i) => {
    for (const second of rehearsals.slice(i + 1)) {
      // The rest starts later still.
      if (second.startsAt >= first.endsAt) break;
      const people = refs(
        first.called.filter((id) => second.called.includes(id)),
      );
      const [move, stay] =
        first.called.length < second.called.length
          ? [first, second]
          : [second, first];
      if (people.length > (clashes.get(move.id)?.people.length ?? 0))
        clashes.set(move.id, {
          rehearsals: [toDto(move), toDto(stay)],
          people,
        });
    }
  });
  return [...clashes.values()].sort((a, b) =>
    a.rehearsals[0].startsAt.localeCompare(b.rehearsals[0].startsAt),
  );
}

const toDto = ({ id, spaceId, startsAt, called }: CalledRehearsal) => ({
  id,
  spaceId,
  startsAt: startsAt.toISOString(),
  called: called.length,
});
