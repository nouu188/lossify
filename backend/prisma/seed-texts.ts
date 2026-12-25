import { DEFAULT_PARTS } from '../src/contracts/constants';
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  isLanguage,
} from '../src/contracts/language';
import type { Language } from '../src/contracts/language';

/** What the demo club wrote down itself. Names of people and songs, and of most shows, are the same in both languages. */
const en = {
  club: 'Lossless Music Club',
  oldClub: 'Lossless Guitar Club',

  clubRoom: 'Club room',
  studio: 'Studio B2',
  hall: 'Hall A',
  mainHall: 'Main hall',
  library: 'Library, ground floor',
  yard: 'Courtyard',

  yearEnd: {
    description: "The club's year-end concert.",
    sections: ['Opening', 'Main set', 'With the audience', 'Finale'],
    chooseSongs: 'First meeting: we choose the songs',
    together: 'Singers and band together',
    runThrough: 'Run-through',
    late: 'Class ends at 19:00, there by 19:20',
    away: 'Family trip',
  },
  acoustic: {
    description: 'An acoustic evening in the club room, for about 40 people.',
    sections: ['Section 1', 'Section 2'],
  },
  freshmen: {
    name: 'Welcome Freshmen Show',
    description: "The club's evening for new students.",
    sections: ['Opening', 'Main set'],
  },
  dressRehearsal: 'Dress rehearsal',
  gear: {
    amp: 'Guitar amp',
    cables: 'Instrument cables',
    fourOfThem: '4 of them',
    withStand: 'with the stand and pedal',
  },
  firstNight: {
    description: 'The first show the club put on by itself.',
    section: 'Main set',
  },
  smallStage: {
    description: 'Six songs without amplifiers.',
    sections: ['Before the break', 'After the break'],
  },
  seeYou: {
    oldName: 'Farewell Show',
    description: 'For everyone who graduates this term.',
    section: 'Main set',
  },
  /** Planned once and deleted. */
  openMic: 'Open Mic',

  /** What two of the people who ask to join wrote about themselves. */
  requests: ['Economics, second year', 'Quang Huy, IT, third year'],

  /** Marks in a recording. */
  cue: {
    intro: 'Intro',
    verse: 'Verse',
    preChorus: 'Pre-chorus',
    chorus: 'Chorus',
    lastChorus: 'Last chorus',
    bridge: 'Bridge',
    solo: 'Solo',
    keyChange: 'Key change',
    outro: 'Outro',
  },
};

const vi: typeof en = {
  club: 'CLB Âm nhạc Lossless',
  oldClub: 'CLB Guitar Lossless',

  clubRoom: 'Phòng CLB',
  studio: 'Phòng tập B2',
  hall: 'Hội trường A',
  mainHall: 'Hội trường lớn',
  library: 'Thư viện, tầng 1',
  yard: 'Sân trường',

  yearEnd: {
    description: 'Đêm nhạc cuối năm của câu lạc bộ.',
    sections: ['Mở màn', 'Tình ca', 'Giao lưu', 'Kết màn'],
    chooseSongs: 'Buổi đầu: chọn bài',
    together: 'Ghép hát với ban nhạc',
    runThrough: 'Chạy cả chương trình',
    late: 'Học đến 19:00, khoảng 19:20 có mặt',
    away: 'Về quê với gia đình',
  },
  acoustic: {
    description: 'Đêm nhạc mộc tại phòng CLB, khoảng 40 khán giả.',
    sections: ['Phần 1', 'Phần 2'],
  },
  freshmen: {
    name: 'Chào Tân Sinh Viên',
    description: 'Đêm nhạc đón sinh viên mới.',
    sections: ['Mở màn', 'Sân khấu chính'],
  },
  dressRehearsal: 'Tổng duyệt',
  gear: {
    amp: 'Ampli guitar',
    cables: 'Dây jack',
    fourOfThem: '4 sợi',
    withStand: 'kèm chân đàn và pedal',
  },
  firstNight: {
    description: 'Chương trình đầu tiên câu lạc bộ tự tổ chức.',
    section: 'Phần 1',
  },
  smallStage: {
    description: 'Sáu bài, không dùng ampli.',
    sections: ['Trước giờ nghỉ', 'Sau giờ nghỉ'],
  },
  seeYou: {
    oldName: 'Chia Tay Khóa Cũ',
    description: 'Dành cho các bạn tốt nghiệp kỳ này.',
    section: 'Phần 1',
  },
  openMic: 'Hát Cho Nhau Nghe',

  requests: ['K68 Kinh tế', 'Quang Huy, K67 CNTT'],

  cue: {
    intro: 'Intro',
    verse: 'Verse',
    preChorus: 'Pre-chorus',
    chorus: 'Điệp khúc',
    lastChorus: 'Điệp khúc cuối',
    bridge: 'Bridge',
    solo: 'Solo',
    keyChange: 'Chuyển tông',
    outro: 'Outro',
  },
};

/** SEED_LANGUAGE=en writes the demo club in English. */
function seedLanguage(): Language {
  const wanted = process.env.SEED_LANGUAGE || DEFAULT_LANGUAGE;
  if (isLanguage(wanted)) return wanted;
  throw new Error(
    `Not seeded: SEED_LANGUAGE is "${wanted}". Use ${LANGUAGES.join(' or ')}.`,
  );
}
const LANGUAGE = seedLanguage();

export const demo = { vi, en }[LANGUAGE];

/** The specs name a part by its English name. The club has it in its own language. */
export type Part = (typeof DEFAULT_PARTS.en)[number];
export const partName = (part: Part): string =>
  DEFAULT_PARTS[LANGUAGE][DEFAULT_PARTS.en.indexOf(part)];
