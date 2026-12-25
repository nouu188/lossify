import { DEFAULT_PARTS } from '../contracts/constants';
import { DEFAULT_LANGUAGE, isLanguage } from '../contracts/language';
import type { Language } from '../contracts/language';
import { WEEKDAYS } from '../contracts/logic';
import type { ZonedParts } from '../contracts/logic';

/** Of a longer list only the first names, and how many more there are. */
interface People {
  names: string[];
  more: number;
}
interface InSong {
  song: string;
  part: string;
}
interface ToBring {
  things: string[];
  venue: string;
}

const EN_MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sept Oct Nov Dec'.split(' ');
/** "2026-12-26" → "26 Dec", like the page */
const enDate = (ymd: string) => {
  const [, month, day] = ymd.split('-').map(Number);
  return `${day} ${EN_MONTHS[month - 1]}`;
};
/** "2027-01-02" → "2/1", like the page */
const viDate = (ymd: string) =>
  ymd.split('-').slice(1).map(Number).reverse().join('/');

/**
 * The few texts the server writes itself, because they leave the app or are stored: the calendar feed, the suggestions
 * of Lossify AI and the first names in a new club. Everything else is a reason with values, and the page writes the
 * sentence.
 */
const en = {
  calendar: {
    name: (club: string) => `Lossify: ${club}`,
    rehearsal: (show: string) => `Rehearsal: ${show}`,
    show: (show: string) => `Show: ${show}`,
    yourSongs: 'Your songs:',
    key: (keys: string) => `key ${keys}`,
    estimatedEnd: 'The end time is estimated.',
    /** `venue`: '' when the show has none. */
    bring: ({ things, venue }: ToBring) =>
      `Bring ${things.join(', ')} to ${venue || 'the show'}`,
  },
  /** In an answer of Lossify AI: a person who has left the club since. */
  someone: 'a former member',
  /** The card with Apply and Discard. It stays in the language that was on the screen when it was written. */
  suggestion: {
    addSong: (song: string) => `Add “${song}” to Ideas`,
    moveSong: ({ song, n }: { song: string; n: number }) =>
      `Move “${song}” to number ${n}`,
    toLineup: (song: string) => `Add “${song}” to the setlist`,
    changePart: ({ song, part }: InSong) => `Change ${part} in “${song}”`,
    changeKey: (song: string) => `Change the key of “${song}”`,
    planRehearsal: (start: ZonedParts): string =>
      `Plan a rehearsal on ${enTime(start)}`,

    song: 'Song',
    key: 'Key',
    keyChange: 'Key change',
    noKeyChange: 'None',
    tempo: 'Tempo',
    recording: 'Recording',
    fromShow: (show: string) => `From ${show}`,
    place: 'Place',
    ideas: 'Ideas',
    placeIn: ({ section, n }: { section: string; n: number }) =>
      `${section}, number ${n}`,
    nobody: 'Nobody',
    when: 'When',
    fromTo: (start: ZonedParts, end: ZonedParts): string =>
      `${enTime(start)}–${end.hm}${end.ymd === start.ymd ? '' : ' the next day'}`,
    where: 'Where',
    songs: 'Songs in order',
    called: "Who's needed",
    wholeCast: (n: number) => `Everyone in the show (${n})`,
    people: (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`,

    songExists: ({ song, artist }: { song: string; artist: string }) =>
      `“${song}”${artist ? ` by ${artist}` : ''} is already in this show.`,
    notListed: ({ name, part }: { name: string; part: string }) =>
      `${name} hasn't said they can do ${part}.`,
    otherKey: ({ name, key }: { name: string; key: string }) =>
      `The key that suits ${name} is ${key}.`,
    doubleBooked: (people: People): string =>
      `${enPeople(people)} ${isOne(people) ? 'is' : 'are'} also needed at another rehearsal at this time.`,
    placeBusy: "There's another rehearsal at this place at the same time.",
    notFree: (people: People): string =>
      `${enPeople(people)} ${isOne(people) ? "hasn't" : "haven't"} marked this whole time as free.`,
    afterShow: 'This rehearsal is after the show.',
  },
  /** Names from here on: the club changes them as it likes, and nobody translates them again. */
  firstParts: [...DEFAULT_PARTS.en] as string[],
  firstSection: 'Section 1',
};
export type ServerTexts = typeof en;

/** "Sat 26 Dec, 19:00" */
const enTime = ({ ymd, hm, weekday }: ZonedParts) =>
  `${WEEKDAYS[weekday]} ${enDate(ymd)}, ${hm}`;
const isOne = ({ names, more }: People) => names.length + more === 1;
/** "An, Bình and 3 more" */
const enPeople = ({ names, more }: People) => {
  const all = more > 0 ? [...names, `${more} more`] : names;
  return all.length < 2
    ? all.join('')
    : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
};

const vi: ServerTexts = {
  calendar: {
    name: (club) => `Lossify: ${club}`,
    rehearsal: (show) => `Buổi tập ${show}`,
    show: (show) => `Buổi diễn ${show}`,
    yourSongs: 'Bài của bạn:',
    key: (keys) => `tông ${keys}`,
    estimatedEnd: 'Giờ kết thúc là ước tính.',
    bring: ({ things, venue }) =>
      `Mang ${things.join(', ')} ${venue ? `đến ${venue}` : 'đi diễn'}`,
  },
  someone: 'một thành viên cũ',
  suggestion: {
    addSong: (song) => `Thêm “${song}” vào Đề xuất`,
    moveSong: ({ song, n }) => `Chuyển “${song}” thành bài thứ ${n}`,
    toLineup: (song) => `Thêm “${song}” vào setlist`,
    changePart: ({ song, part }) => `Phân công ${part} bài “${song}”`,
    changeKey: (song) => `Đổi tông bài “${song}”`,
    planRehearsal: (start) =>
      `Xếp lịch tập ${VI_DAYS[start.weekday]}\u00a0${viDate(start.ymd)}, ${start.hm}`,

    song: 'Bài',
    key: 'Tông',
    keyChange: 'Tông sau khi chuyển',
    noKeyChange: 'Không chuyển tông',
    tempo: 'Tempo',
    recording: 'Bản thu',
    fromShow: (show) => `Lấy từ ${show}`,
    place: 'Thứ tự',
    ideas: 'Đề xuất',
    placeIn: ({ section, n }) => `${section}, bài ${n}`,
    nobody: 'Chưa có người',
    when: 'Thời gian',
    fromTo: (start, end) =>
      `${viTime(start)}–${end.hm}${end.ymd === start.ymd ? '' : ' hôm sau'}`,
    where: 'Địa điểm',
    songs: 'Thứ tự bài',
    called: 'Người tập',
    wholeCast: (n) =>
      n > 1 ? `Cả ${n} người trong chương trình` : `${n} người`,
    people: (n) => `${n} người`,

    songExists: ({ song, artist }) =>
      `Chương trình đã có “${song}”${artist ? ` của ${artist}` : ''}.`,
    notListed: ({ name, part }) =>
      `${name} chưa cho biết có thể nhận ${part} hay không.`,
    otherKey: ({ name, key }) => `Tông hợp giọng ${name} là ${key}.`,
    doubleBooked: (people) => `${viPeople(people)} có buổi tập khác cùng giờ.`,
    placeBusy: 'Địa điểm này đã có buổi tập khác cùng giờ.',
    notFree: (people) => `${viPeople(people)} chưa báo rảnh trọn buổi này.`,
    afterShow: 'Lúc đó chương trình đã diễn xong.',
  },
  firstParts: [...DEFAULT_PARTS.vi],
  firstSection: 'Phần 1',
};

/** As they stand inside a sentence. The space in a date does not break. */
const VI_DAYS = [
  'Chủ\u00a0nhật',
  ...['Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy'].map((day) => `thứ\u00a0${day}`),
];
/** "T7 26/12, 19:00" */
const viTime = ({ ymd, hm, weekday }: ZonedParts) =>
  `${weekday === 0 ? 'CN' : `T${weekday + 1}`}\u00a0${viDate(ymd)}, ${hm}`;
/** "An, Bình và 3 người khác" */
const viPeople = ({ names, more }: People) => {
  const all = more > 0 ? [...names, `${more} người khác`] : names;
  return all.length < 2
    ? all.join('')
    : `${all.slice(0, -1).join(', ')} và ${all.at(-1)}`;
};

const TEXTS: Record<Language, ServerTexts> = { vi, en };

/** For `User.language`, which is null until somebody chooses. */
export const languageOf = (stored: string | null | undefined): Language =>
  isLanguage(stored) ? stored : DEFAULT_LANGUAGE;

export const textsFor = (language: string | null | undefined): ServerTexts =>
  TEXTS[languageOf(language)];
