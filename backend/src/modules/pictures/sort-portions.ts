import { SORT } from '../../contracts/api';
import type { DriveRef, SortAnswer, SortChoice } from '../../contracts/api';
import { MINUTE } from '../../contracts/logic';
import { portionsOf } from './sort-order';
import type { ListedPicture, Placed } from './sort-order';

// Who gets which pictures, and what an answer changes. Pure: no database, no network, no clock of its own.

/**
 * One letter for each picture of a portion, in its order:
 *   .  nobody has seen it
 *   !  it did not load for the person who has it   ?  the same, and now somebody else has it
 *   0  skipped   1  chosen   2  one of the best   3 4 5  the same, by the word of an admin, which only an admin changes
 *   n  Google has no picture of it at the moment (deleted, closed, no preview): counted nowhere, comes back by itself
 *   x  did not load for two people: put aside until an admin lets it in again
 *   w  came into the folder after everything was seen: waits until an admin lets it in
 *   a … j  out: was . 0 1 2 n x w 3 4 5. An admin hid it, or it is not in its album any more, or it stands in another
 *          portion too (withoutOut). Nobody sees it here, and it can come back as it was
 */
export type Letters = string;

const OPEN = '.!?';
const ANSWERED = '012345';
const CHOICES: readonly SortChoice[] = ['skip', 'choose', 'best'];
const WAS = '.012nxw345';
const HIDDEN = 'abcdefghij';

/** Somebody still has to look at it. */
export const isOpen = (letter: string): boolean => OPEN.includes(letter);
export const isHidden = (letter: string): boolean => HIDDEN.includes(letter);
/** null: no answer yet, or nobody can see it. */
export const choiceOf = (letter: string): SortChoice | null => {
  const at = ANSWERED.indexOf(letter);
  return at === -1 ? null : CHOICES[at % CHOICES.length];
};
/** What it is, or would be if it came back. */
const underneath = (letter: string): string =>
  isHidden(letter) ? WAS[HIDDEN.indexOf(letter)] : letter;
/** People have said something about these pictures, also about those that nobody can see now. */
export const hasAnswers = (letters: Letters): boolean =>
  [...letters].some((letter) => choiceOf(underneath(letter)) !== null);

/**
 * An answer that comes late changes a letter only upwards. The word of an admin is above every answer, and so is what is
 * out: no answer brings a picture back.
 */
const rankOf = (letter: string): number =>
  isHidden(letter) || '345'.includes(letter) ? 9 : ANSWERED.indexOf(letter) + 1;

/**
 * The letters with a person's answers. Whoever has the portion may change everything in it. Answers that arrive after
 * somebody else went on with it only fill what is still open, and a yes wins over a no. The same request twice changes
 * nothing.
 */
export function withAnswers(
  letters: Letters,
  answers: readonly { at: number; answer: SortAnswer }[],
  isTheirs: boolean,
): Letters {
  const all = [...letters];
  for (const { at, answer } of answers) {
    const now = all[at];
    if (now === undefined) continue;
    if (answer === 'failed') {
      if (isTheirs && now === '.') all[at] = '!';
      if (isTheirs && now === '?') all[at] = 'x';
      continue;
    }
    const next = ANSWERED[CHOICES.indexOf(answer)];
    const mayChange = isTheirs && rankOf(now) < 9;
    if (mayChange || rankOf(next) > rankOf(now)) all[at] = next;
  }
  return all.join('');
}

/** The letters with an admin's word on one picture. */
export const decided = (
  letters: Letters,
  at: number,
  answer: SortChoice,
): Letters =>
  letters.slice(0, at) +
  ANSWERED[CHOICES.length + CHOICES.indexOf(answer)] +
  letters.slice(at + 1);

/** Takes a picture out, or brings it back as it was. */
export function withHidden(
  letters: Letters,
  at: number,
  hide: boolean,
): Letters {
  const now = letters[at];
  if (now === undefined || isHidden(now) === hide) return letters;
  // What did not load once is tried again when it comes back.
  const next = hide
    ? HIDDEN[Math.max(0, WAS.indexOf(now))]
    : WAS[HIDDEN.indexOf(now)];
  return letters.slice(0, at) + next + letters.slice(at + 1);
}

/** When a portion changes hands: what did not load for the one before is tried once more. */
export const handedOver = (letters: Letters): Letters =>
  letters.replaceAll('!', '?');

/** What waits, and what did not load, can be given out. */
export const letIn = (letters: Letters): Letters =>
  letters.replace(/[wx]/g, '.');

export interface Counts {
  /** Without what nobody can see. */
  pictures: number;
  seen: number;
  /** With the best ones. */
  chosen: number;
  best: number;
  /** Did not load for two people. */
  failed: number;
  waiting: number;
}
export function countOf(portions: readonly { letters: Letters }[]): Counts {
  const count: Counts = {
    pictures: 0,
    seen: 0,
    chosen: 0,
    best: 0,
    failed: 0,
    waiting: 0,
  };
  for (const { letters } of portions)
    for (const letter of letters) {
      if (letter === 'x') count.failed++;
      if (letter === 'w') count.waiting++;
      const choice = choiceOf(letter);
      if (!isOpen(letter) && !choice) continue;
      count.pictures++;
      if (choice) count.seen++;
      if (choice && choice !== 'skip') count.chosen++;
      if (choice === 'best') count.best++;
    }
  return count;
}

/* Who gets what */

const GOLDEN = (Math.sqrt(5) - 1) / 2;
/** The order in which portions are given out: whenever people stop, what was seen is spread evenly over the evening. */
export const turnOf = (position: number): number => (position * GOLDEN) % 1;

export interface PortionState {
  id: string;
  position: number;
  letters: Letters;
  takenById: string | null;
  takenAt: Date | null;
  /** Last answer of whoever has it. Null: none yet. */
  answeredAt: Date | null;
}

export const LEASE_MS = 30 * MINUTE;
/** When nothing else is left, somebody who has been still for this long is not waited for. */
export const SHORT_LEASE_MS = 5 * MINUTE;
/** The same for somebody who opened the link and has not answered anything. */
export const LOOKING_MS = 1.5 * MINUTE;

const lastOf = ({ answeredAt, takenAt }: PortionState): number =>
  (answeredAt ?? takenAt)?.getTime() ?? 0;
export const isHeld = (portion: PortionState, now: number): boolean =>
  portion.takenById !== null && now - lastOf(portion) < LEASE_MS;
const isStill = (portion: PortionState, now: number): boolean =>
  now - lastOf(portion) >= (portion.answeredAt ? SHORT_LEASE_MS : LOOKING_MS);

/** People who have pictures in front of them. Not only who has answered: everybody begins each portion without an answer. */
export const helpingIn = (
  portions: readonly PortionState[],
  now: number,
): number =>
  new Set(
    portions.filter((p) => !isStill(p, now)).flatMap((p) => p.takenById ?? []),
  ).size;

/**
 * The portion for this person: their own unfinished one, a fresh one, one that somebody left, one that is not touched any
 * more. `after`: the one they have just gone through. Whatever is still open in it is for others.
 */
export function nextPortion(
  portions: readonly PortionState[],
  memberId: string,
  now: number,
  after?: string,
): PortionState | null {
  const open = portions
    .filter((p) => p.id !== after && [...p.letters].some(isOpen))
    .sort((a, b) => turnOf(a.position) - turnOf(b.position));
  const mine = open.find((p) => p.takenById === memberId && isHeld(p, now));
  if (mine) return mine;
  const free = open.filter((p) => !isHeld(p, now));
  return (
    // Fresh ones first: they show more of the evening than the rest of a portion.
    free.find((p) => !/[0-5!?]/.test(p.letters)) ??
    free.find((p) => p.letters.includes('.')) ??
    // What did not load for one person comes last: Google may only have been slow.
    free[0] ??
    open
      .filter((p) => isStill(p, now))
      .sort((a, b) => lastOf(a) - lastOf(b))[0] ??
    null
  );
}

/* A look into the folders */

export interface StoredPortion {
  id: string;
  albumId: string;
  pictures: DriveRef[];
  letters: Letters;
}
export type NewPortion = Omit<StoredPortion, 'id'>;
export interface Looked {
  /** Everything Google named, also what sort-order.ts left out. */
  files: readonly ListedPicture[];
  /** What it kept, in order. */
  pictures: readonly Placed[];
  /** Albums that were read to the end. Only there a missing file is gone. */
  whole: ReadonlySet<string>;
  /** Albums whose pictures were all here at an earlier look. New files in them wait once everything was seen. */
  settled: ReadonlySet<string>;
  /** Pictures that have a place already, by Drive id. */
  known: ReadonlySet<string>;
}

/**
 * What a look into the folders changes. Answers always stay. Once everything was seen, new files wait for an admin, except
 * those of an album that has only now been added: that was an admin's wish.
 */
export function afterReading(
  stored: readonly StoredPortion[],
  { files, pictures, whole, settled, known }: Looked,
  max: number = SORT.pictures,
): {
  changed: { id: string; letters: Letters }[];
  added: NewPortion[];
  isFull: boolean;
} {
  const there = new Map(files.map((file) => [file.driveId, file]));
  const { pictures: total, seen } = countOf(stored);
  const isDone = total > 0 && seen === total;

  const changed = stored.flatMap(({ id, albumId, pictures: refs, letters }) => {
    const next = [...letters]
      .map((letter, i) => {
        const file = there.get(refs[i].driveId);
        if (file?.hasPreview)
          return letter === 'n' ? (isDone ? 'w' : '.') : letter;
        const isGone = file !== undefined || whole.has(albumId);
        return isOpen(letter) && isGone ? 'n' : letter;
      })
      .join('');
    return next === letters ? [] : [{ id, letters: next }];
  });

  const fresh = pictures.filter((file) => !known.has(file.driveId));
  const room = Math.max(0, max - known.size);
  const added = portionsOf(fresh.slice(0, room)).map((some): NewPortion => {
    const { albumId } = some[0];
    const letter = isDone && settled.has(albumId) ? 'w' : '.';
    return {
      albumId,
      pictures: some.map(({ driveId, resourceKey }) => ({
        driveId,
        resourceKey,
      })),
      letters: letter.repeat(some.length),
    };
  });
  return { changed, added, isFull: fresh.length > room };
}

/* What is out */

/** Of two places of one picture the one that says more counts, in this order. */
const SAYS = 'nxw?!.012345';

/**
 * The letters of the portions that count, with the pictures that `isOut` names taken out, and every other one back as it was.
 * A picture that stands in two of them, because it lies in two albums, counts once.
 */
export function withoutOut(
  portions: readonly StoredPortion[],
  isOut: (albumId: string, driveId: string) => boolean,
): { id: string; letters: Letters }[] {
  const places = new Map<string, { id: string; at: number; says: number }>();
  for (const { id, albumId, pictures, letters } of portions)
    pictures.forEach(({ driveId }, at) => {
      if (isOut(albumId, driveId)) return;
      const says = SAYS.indexOf(underneath(letters[at]));
      const other = places.get(driveId);
      if (!other || says > other.says) places.set(driveId, { id, at, says });
    });
  return portions.flatMap(({ id, pictures, letters }) => {
    const next = pictures.reduce((all, { driveId }, at) => {
      const place = places.get(driveId);
      return withHidden(all, at, place?.id !== id || place.at !== at);
    }, letters);
    return next === letters ? [] : [{ id, letters: next }];
  });
}
