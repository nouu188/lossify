import { findClashes } from './clashes';
import type { CalledRehearsal } from './clashes';

const rehearsal = (
  id: string,
  from: string,
  to: string,
  ...called: string[]
): CalledRehearsal => ({
  id,
  spaceId: `show-${id}`,
  startsAt: new Date(`2026-12-25T${from}:00Z`),
  endsAt: new Date(`2026-12-25T${to}:00Z`),
  called,
});
const clashesOf = (...rehearsals: CalledRehearsal[]) =>
  findClashes(rehearsals, (ids) =>
    ids.map((memberId) => ({ memberId, name: memberId })),
  ).map(({ rehearsals: [move, stay], people }) => [
    move.id,
    stay.id,
    people.map((p) => p.name),
  ]);

describe('findClashes', () => {
  it('names the people both call, and the one that calls fewer first', () => {
    expect(
      clashesOf(
        rehearsal('big', '19:00', '21:00', 'an', 'lan', 'mai'),
        rehearsal('small', '19:30', '21:00', 'an', 'zoe'),
      ),
    ).toEqual([['small', 'big', ['an']]]);
  });

  it('is quiet when nobody is needed twice or one ends as the other begins', () => {
    expect(
      clashesOf(
        rehearsal('a', '18:00', '19:00', 'an'),
        rehearsal('b', '19:00', '21:00', 'an'),
        rehearsal('c', '19:00', '21:00', 'lan'),
      ),
    ).toEqual([]);
  });

  it('lists each one that should move once, against the one it shares most people with', () => {
    expect(
      clashesOf(
        rehearsal('a', '19:00', '21:00', 'an', 'lan', 'mai'),
        rehearsal('b', '19:00', '21:00', 'an'),
        rehearsal('c', '19:00', '21:00', 'an', 'lan'),
      ),
    ).toEqual([
      ['b', 'a', ['an']],
      ['c', 'a', ['an', 'lan']],
    ]);
  });
});
