import { normalizeText } from '../../contracts/logic';

/** What stands in for people who asked to be left out. They never get a code. */
export const OPTED_OUT = 'a member who opted out';
/** In front of a name in the place of an id: this code stands for the words alone, and for no member. */
const WRITTEN = 'written:';

export interface RosterPerson {
  id: string;
  name: string;
  /** null = the reader may not see it. */
  email: string | null;
  excluded: boolean;
  /** The reader finds them in the app: in a show of their own, or in the member list. */
  known: boolean;
}

export type CodeKind = 'person' | 'song' | 'show' | 'rehearsal';
const PREFIX = { person: 'P', song: 'S', show: 'V', rehearsal: 'R' } as const;

/**
 * Short stand-ins for database ids, stable for one chat and stored with it: P = person, S = song,
 * V = show, R = rehearsal. The model only ever sees the codes.
 */
export class Codes {
  private readonly byId = new Map<string, string>();

  constructor(private readonly idByCode: Record<string, string> = {}) {
    for (const [code, id] of Object.entries(idByCode)) this.byId.set(id, code);
  }

  /** The code of this record; a new one the first time it is mentioned. */
  of(kind: CodeKind, id: string): string {
    const known = this.byId.get(id);
    if (known) return known;
    const prefix = PREFIX[kind];
    const used = Object.keys(this.idByCode).filter((c) => c[0] === prefix);
    const code = `${prefix}${used.length + 1}`;
    this.idByCode[code] = id;
    this.byId.set(id, code);
    return code;
  }

  id(kind: CodeKind, code: string): string | null {
    return code.startsWith(PREFIX[kind]) ? (this.idByCode[code] ?? null) : null;
  }

  toJSON(): Record<string, string> {
    return this.idByCode;
  }
}

/** Shared by too many people and artists to stand for one member. */
const FAMILY_NAMES = new Set(
  (
    'nguyen tran le pham huynh phan vo dang bui do ho ngo truong trinh ' +
    'doan luu chu'
  ).split(' '),
);

/** Given names that are also everyday words. Written in lower case they are read as the word. */
const EVERYDAY_WORDS = new Set(
  (
    'an anh ba bao binh chi dung em ha hai hay hoa hong khoa la lam lan ' +
    'long mai may minh my nam ngan nhi quan sang sao son song tam thanh ' +
    'thu tinh trang tu tuan van vi viet vu y yen'
  ).split(' '),
);

/** Written in front of a name: "Chị Linh" is Linh, not somebody with a longer name. */
const FORMS_OF_ADDRESS = new Set(
  'anh ba bac ban chi chu co em mr mrs ms ong thay'.split(' '),
);

interface Word {
  text: string;
  base: string;
  marks: string;
  start: number;
  end: number;
}

/** Tone marks in any order, so "Thủy" and "Thuỷ" are the same name. */
function marksOf(word: string): string {
  const marks = word.normalize('NFD').match(/[\p{M}đĐ]/gu) ?? [];
  return marks
    .map((m) => m.toLowerCase())
    .sort()
    .join('');
}

function wordsOf(text: string): Word[] {
  return [...text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => ({
    text: m[0],
    base: normalizeText(m[0]),
    marks: marksOf(m[0]),
    start: m.index,
    end: m.index + m[0].length,
  }));
}

/** People type names with or without accents; wrong accents mean another word ("tuần" is not "Tuấn"). */
const sameWord = (typed: Word, name: Word): boolean =>
  typed.base === name.base &&
  (typed.marks === '' || typed.marks === name.marks);

const isCapitalised = (word: Word): boolean => /^\p{Lu}/u.test(word.text);
/** Written like a name. "LINH" is not: in capitals, nothing shows where a name ends. */
const isTitleCase = (word: Word): boolean =>
  /^\p{Lu}[^\p{Lu}]*$/u.test(word.text);

/** The ways people write one name, longest first: whole, short and reversed forms, then the given name. */
function formsOf(name: string): Word[][] {
  const words = wordsOf(name);
  if (words.length < 2) return words.length === 0 ? [] : [words];
  const first = words[0];
  const last = words[words.length - 1];
  const forms = [words, words.slice(-2), [first, last], [last, first]];
  // Vietnamese order puts the given name last, other orders first.
  if (!FAMILY_NAMES.has(last.base) || words.length > 2) forms.push([last]);
  if (!FAMILY_NAMES.has(first.base)) forms.push([first]);
  return forms.sort((a, b) => b.length - a.length);
}

const EMAIL = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]+/g;
/** Also without https: "meet.google.com/abc", "club.example:8443/join/x", "site.vn?code=x". A bare "site.vn" looks like "Mr.Siro". */
const LINK =
  /\b(?:https?:\/\/|www\.|(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/|\?[^\s=]+=))\S+/gi;

/**
 * Everyone in the club, and the two directions between their names and the codes of one chat. All names are kept from the
 * model, but whoever asks learns nothing here about people whom the app does not show them.
 */
export class NameGuard {
  private readonly people: (RosterPerson & { forms: Word[][] })[];
  private readonly byId: Map<string, RosterPerson>;

  constructor(
    roster: RosterPerson[],
    private readonly codes: Codes,
    /** What people read in the place of somebody who has left the club since. */
    private readonly unknown: string,
  ) {
    this.people = roster.map((p) => ({ ...p, forms: formsOf(p.name) }));
    this.byId = new Map(roster.map((p) => [p.id, p]));
  }

  name(memberId: string): string {
    if (memberId.startsWith(WRITTEN)) return memberId.slice(WRITTEN.length);
    return this.byId.get(memberId)?.name ?? this.unknown;
  }

  isExcluded(memberId: string): boolean {
    return this.byId.get(memberId)?.excluded ?? true;
  }

  /** How the model sees this person. */
  label(memberId: string): string {
    return this.isExcluded(memberId)
      ? OPTED_OUT
      : this.codes.of('person', memberId);
  }

  /**
   * In the place of a name in a text. Whoever the reader cannot find in the app stays a name: the reader gets back what
   * was written, not who that is, and no tool knows the code.
   */
  private standIn(memberIds: string[], written: string, last: string): string {
    const known = memberIds.filter((id) => this.byId.get(id)?.known);
    if (known.length === 0) return this.codes.of('person', WRITTEN + written);
    return known.length === 1 ? this.label(known[0]) : `someone called ${last}`;
  }

  /** What a person typed: every name that means one member becomes their code. */
  hideNames(text: string): string {
    return this.replaceNames(this.hideAddresses(this.escapeCodes(text)), true);
  }

  /**
   * For every text that people wrote: a room "P5" or a medley "P2" is no person, and reads "P.5" and "P.2".
   * showNames() takes the dot away again.
   */
  escapeCodes(text: string): string {
    return text.replace(CODE, (written, dots: string, number: string) =>
      this.isPerson(number) ? `P.${dots}${number}` : written,
    );
  }

  /** No code is higher, with room for names in several spellings, so a room "P301" can stay as it is. */
  private isPerson(number: string): boolean {
    return Number(number) <= 2 * this.people.length;
  }

  /** Club text such as titles: whole names only, because "Nàng Thơ" is a song and not a member called Thơ. */
  hideFullNames(text: string): string {
    return this.replaceNames(this.hideAddresses(text), false);
  }

  private hideAddresses(text: string): string {
    return text
      .replace(EMAIL, (address) => {
        const owner = this.people.find(
          (p) => p.email === address.toLowerCase(),
        );
        return owner ? this.label(owner.id) : '[email removed]';
      })
      .replace(LINK, '[link removed]');
  }

  private replaceNames(text: string, isMessage: boolean): string {
    const words = wordsOf(text);
    let out = '';
    let copied = 0;
    for (let i = 0; i < words.length;) {
      const hit = this.match(text, words, i, isMessage);
      if (hit) {
        const { start } = words[i];
        const last = words[i + hit.length - 1];
        const written = text.slice(start, last.end);
        out += text.slice(copied, start);
        out += this.standIn(hit.ids, written, last.text);
        copied = last.end;
      }
      i += hit?.length ?? 1;
    }
    return out + text.slice(copied);
  }

  /** Members whose name starts at word i, preferring the longest form anybody has. */
  private match(
    text: string,
    words: Word[],
    i: number,
    isMessage: boolean,
  ): { ids: string[]; length: number } | null {
    let best: { ids: string[]; length: number } | null = null;
    for (const person of this.people) {
      const form = person.forms.find(
        (f) =>
          (isMessage || f.length > 1) &&
          f.every((w, k) => words[i + k] && sameWord(words[i + k], w)),
      );
      if (!form) continue;
      const whole = form.length > 1 && form === person.forms[0];
      if (!whole && !standsAlone(text, words, i, form.length, isMessage))
        continue;
      if (!best || form.length > best.length)
        best = { ids: [person.id], length: form.length };
      else if (form.length === best.length) best.ids.push(person.id);
    }
    return best;
  }

  /** For people to read or keep: codes are names again. Unknown codes stay as they are. */
  showNames(text: string): string {
    return text.replace(CODE, (written, dots: string, number: string) => {
      if (dots)
        return this.isPerson(number) ? `P${dots.slice(1)}${number}` : written;
      const id = this.codes.id('person', written);
      return id ? this.name(id) : written;
    });
  }

  /** Same for text that arrives in pieces: the last word waits until it is complete. */
  streamNames(): { push(delta: string): string; end(): string } {
    let held = '';
    return {
      push: (delta) => {
        const text = held + delta;
        const cut = text.search(LAST_WORD);
        held = text.slice(cut);
        return this.showNames(text.slice(0, cut));
      },
      end: () => {
        const rest = this.showNames(held);
        held = '';
        return rest;
      },
    };
  }
}

/** "P2", or with dots what escapeCodes() made of it. */
const CODE = /(?<![\p{L}\p{N}_])P(\.*)(\d+)(?![A-Za-z0-9_])/gu;
/** Empty when the text ends with a space or a sign. */
const LAST_WORD = /(?:(?<![\p{L}\p{N}_])P\.+)?[\p{L}\p{N}_]*$/u;

/** A short form is not a member when it is an everyday word or part of a longer name ("Mỹ Tâm"). */
function standsAlone(
  text: string,
  words: Word[],
  first: number,
  length: number,
  isMessage: boolean,
): boolean {
  const last = first + length - 1;
  if (length === 1 && !isCapitalised(words[first]))
    return !EVERYDAY_WORDS.has(words[first].base);
  // Two words written like names with one space between them, the second at index i.
  const joined = (i: number): boolean =>
    i > 0 &&
    i < words.length &&
    isTitleCase(words[i - 1]) &&
    isTitleCase(words[i]) &&
    text.slice(words[i - 1].end, words[i].start) === ' ';
  // "Hỏi Linh": the capital of a first word means nothing. In a title it can be a name: "Hà Anh Tuấn".
  const startsSentence = (i: number): boolean =>
    isMessage &&
    (i === 0 || /[.!?\n:]/.test(text.slice(words[i - 1].end, words[i].start)));
  const continuesName = (i: number): boolean =>
    joined(i) &&
    !startsSentence(i - 1) &&
    (!FORMS_OF_ADDRESS.has(words[i - 1].base) || continuesName(i - 1));
  return !joined(last + 1) && !continuesName(first);
}
