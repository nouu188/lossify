/**
 * Demo data for one club, in Vietnamese. Deletes every row first, then inserts.
 * Run from backend/: `yarn db:seed` (uses DATABASE_URL, default file:./dev.db). In English: SEED_LANGUAGE=en.
 * Refuses in production, with a database online, and on a database where somebody signed in with Google: it is somebody's real club then.
 * A real club starts with `yarn club:create`.
 * Deterministic content (mulberry32 seed 42); every date is relative to the run time in Asia/Ho_Chi_Minh.
 */
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { assertFile } from '../scripts/only-a-file';
import { Prisma, PrismaClient } from '../src/generated/prisma/client';
import { DEFAULT_PARTS, DEFAULT_TIMEZONE } from '../src/contracts/api';
import type {
  Cover,
  GearAnswer,
  LineupSection,
  Meter,
  Readiness,
  RehearsalReply,
  SongCue,
  SongPart,
} from '../src/contracts/api';
import {
  DAY,
  HOUR,
  addDaysYmd,
  answerDay,
  calledMemberIds,
  gearKey,
  lineupNumbers,
  isVoicePart,
  songDedupeKey,
  todayYmd,
  zonedParts,
  zonedToInstant,
} from '../src/contracts/logic';
import { seedAiRuns } from './seed-ai-runs';
import { seedHistory } from './seed-history';
import { pastShows } from './seed-past-shows';
import { demo, partName } from './seed-texts';
import type { Part } from './seed-texts';

assertFile(process.env.DATABASE_URL);
const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({
    url: process.env.DATABASE_URL ?? 'file:./dev.db',
  }),
});

const TZ = DEFAULT_TIMEZONE;
const NOW = new Date();
const TODAY = todayYmd(TZ, NOW.getTime());
const json = (value: unknown) => value as Prisma.InputJsonValue;

/** Instant at `hm` local time, `days` days from today (negative = past). */
const at = (days: number, hm: string): Date =>
  zonedToInstant(addDaysYmd(TODAY, days), hm, TZ);

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(42);
const sample = <T>(xs: readonly T[], n: number): T[] => {
  const pool = [...xs];
  const out: T[] = [];
  while (out.length < n && pool.length > 0) {
    out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  }
  return out;
};

/* ------------------------------------------------------------------------- */
/* People                                                                     */
/* ------------------------------------------------------------------------- */

interface Person {
  key: string; // short key used in the specs below
  email: string;
  name: string;
  clubRole: 'admin' | 'member';
  capabilities: Part[];
  hasAccount: boolean; // false = pending email invite
}

const REGULARS = [
  'Minh Đức',
  'Hà Thu',
  'Hướng',
  'Thành Nguyễn',
  'Thắng Vũ',
  'Lý Anh',
  'Dương TK',
  'Đức Duy',
  'Hoài Nam',
  'Ngọc Hân',
  'Nguyễn Ngân',
  'Như Ngọc',
  'Mỹ Ngọc',
  'Anh Nhật',
  'Lan Phạm',
  'Quang Huy',
  'Thảo Vy',
  'Khánh Linh',
  'Gia Bảo',
  'Phương Anh',
];

const people: Person[] = [
  {
    key: 'president',
    email: 'president@lossify.local',
    name: 'Chu Lê Đức Anh',
    clubRole: 'admin',
    capabilities: ['Vocals', 'Acoustic guitar'],
    hasAccount: true,
  },
  {
    key: 'coordinator',
    email: 'coordinator@lossify.local',
    name: 'Tam Lê',
    clubRole: 'member',
    capabilities: ['Keyboard', 'Vocals'],
    hasAccount: true,
  },
  {
    key: 'minh-an',
    email: 'member@lossify.local',
    name: 'Minh An',
    clubRole: 'member',
    capabilities: ['Vocals', 'Acoustic guitar'],
    hasAccount: true,
  },
  {
    key: 'newcomer',
    email: 'newcomer@lossify.local',
    name: 'Bảo Ngọc',
    clubRole: 'member',
    capabilities: [],
    hasAccount: true,
  },
  {
    key: 'invitee',
    email: 'invitee@lossify.local',
    name: 'Invitee',
    clubRole: 'member',
    capabilities: [],
    hasAccount: false,
  },
  ...REGULARS.map((name, i): Person => ({
    key: `m${String(i + 1).padStart(2, '0')}`,
    email: `m${String(i + 1).padStart(2, '0')}@lossify.local`,
    name,
    clubRole: 'member',
    capabilities: sample(DEFAULT_PARTS.en, 1 + Math.floor(rnd() * 3)),
    hasAccount: true,
  })),
];
/** They found the link in a post, and wait for an answer. The last one has the name of a member. */
const ASKING: {
  email: string;
  name: string;
  capabilities: Part[];
  note: string | null;
  askedAt: Date;
}[] = [
  {
    email: 'r01@lossify.local',
    name: 'Bùi Gia Khang',
    capabilities: ['Drums', 'Cajon'],
    note: demo.requests[0],
    askedAt: at(-2, '21:15'),
  },
  {
    email: 'r02@lossify.local',
    name: 'Phạm Nhật Mai',
    capabilities: ['Vocals'],
    note: null,
    askedAt: at(-1, '12:40'),
  },
  {
    email: 'r03@lossify.local',
    name: 'Quang Huy',
    capabilities: ['Bass'],
    note: demo.requests[1],
    askedAt: new Date(NOW.getTime() - 3 * HOUR),
  },
];
const byKey = new Map(people.map((p) => [p.key, p]));
const emailOf = (key: string): string => {
  const p = byKey.get(key);
  if (!p) throw new Error(`unknown seed person ${key}`);
  return p.email;
};
/** Some were there from the start, most came in two waves, and a few are new. */
function joinedAt(key: string): Date {
  const first: Record<string, number> = {
    president: 330,
    coordinator: 321,
    'minh-an': 96,
    newcomer: 1,
  };
  if (key in first) return at(-first[key], '20:15');
  const n = Number(key.slice(1)) - 1;
  if (n < 8) return at(n * 9 - 318, '19:40');
  if (n < 15) return at((n - 8) * 9 - 110, '21:05');
  return at((n - 15) * 7 - 34, '18:30');
}
const capsOf = (email: string): Part[] =>
  people.find((p) => p.email === email)?.capabilities ?? [];

/* ------------------------------------------------------------------------- */
/* Shows and songs                                                            */
/* ------------------------------------------------------------------------- */

export interface PartSpec {
  name: Part;
  /** Fixed people (person keys). */
  fixed?: string[];
  /** Part with nobody on it (deliberate gap). */
  gap?: boolean;
}

export interface SongSpec {
  title: string;
  artist: string;
  recording?: string | null;
  chart?: boolean;
  tone?: string | null;
  toneChange?: string | null;
  proposer: string; // person key
  daysAgo: number;
  parts: PartSpec[];
}

/** Idea = in Song ideas (not in the lineup). */
const IDEA = (
  title: string,
  artist: string,
  recording: string | null,
  proposer: string,
  daysAgo: number,
  tone: string | null = null,
): SongSpec => ({
  title,
  artist,
  recording,
  tone,
  proposer,
  daysAgo,
  parts: [],
});

const SHOW1_SECTIONS: { name: string; songs: SongSpec[] }[] = [
  {
    name: demo.yearEnd.sections[0],
    songs: [
      {
        title: 'Tình Cờ',
        artist: '',
        recording: 'https://www.youtube.com/watch?v=js7TTk5yqSE',
        chart: true,
        tone: 'C',
        toneChange: 'D',
        proposer: 'coordinator',
        daysAgo: 12,
        parts: [
          { name: 'Vocals', fixed: ['minh-an', 'president'] },
          { name: 'Acoustic guitar' },
          { name: 'Cajon' },
        ],
      },
      {
        title: 'Cho Anh Lang Thang',
        artist: 'Đen ft. Ngọt',
        recording: 'https://youtu.be/r8W_GDzHW7c',
        chart: true,
        tone: 'Am',
        proposer: 'm02',
        daysAgo: 11,
        parts: [
          { name: 'Vocals' },
          { name: 'Acoustic guitar' },
          { name: 'Bass' },
        ],
      },
      {
        title: 'Quá Lâu',
        artist: 'Vũ.',
        chart: true,
        tone: 'G',
        proposer: 'm04',
        daysAgo: 10,
        parts: [
          { name: 'Vocals' },
          { name: 'Acoustic guitar', fixed: ['minh-an'] },
          { name: 'Drums' },
        ],
      },
    ],
  },
  {
    name: demo.yearEnd.sections[1],
    songs: [
      {
        title: 'Đừng Làm Trái Tim Anh Đau',
        artist: 'Sơn Tùng M-TP',
        recording: 'https://www.youtube.com/watch?v=7u4g483WTzw',
        chart: true,
        tone: 'G',
        proposer: 'm06',
        daysAgo: 9,
        parts: [
          { name: 'Vocals', fixed: ['minh-an'] },
          { name: 'Keyboard' },
          { name: 'Backing vocals' },
        ],
      },
      {
        title: 'Về Ăn Cơm',
        artist: 'Đen',
        tone: 'Dm',
        proposer: 'm08',
        daysAgo: 8,
        parts: [
          { name: 'Acoustic guitar' },
          { name: 'Bass', gap: true },
          { name: 'Cajon' },
        ],
      },
      {
        title: 'Giữa Hòa Bình',
        artist: 'Ngọt',
        proposer: 'coordinator',
        daysAgo: 7,
        parts: [
          { name: 'Vocals', fixed: ['president'] },
          { name: 'Electric guitar' },
          { name: 'Drums' },
        ],
      },
    ],
  },
  {
    name: demo.yearEnd.sections[2],
    songs: [
      {
        title: 'Để Em Rời Xa',
        artist: 'FB Boiz',
        recording: 'https://www.youtube.com/watch?v=KUtaJeL_FzE',
        chart: true,
        tone: 'Em',
        toneChange: 'Gm',
        proposer: 'm07',
        daysAgo: 6,
        parts: [
          { name: 'Vocals' },
          { name: 'Acoustic guitar' },
          { name: 'Backing vocals' },
        ],
      },
      {
        title: 'Những Kẻ Mộng Mơ',
        artist: 'Noo Phước Thịnh',
        tone: 'A',
        proposer: 'm03',
        daysAgo: 5,
        parts: [{ name: 'Vocals' }, { name: 'Keyboard', gap: true }],
      },
    ],
  },
  {
    name: demo.yearEnd.sections[3],
    songs: [
      {
        title: 'Phố Không Em',
        artist: 'Thái Đinh',
        recording: 'https://youtu.be/i_hdxA_SSyo',
        chart: true,
        tone: 'D',
        toneChange: 'E',
        proposer: 'm10',
        daysAgo: 4,
        parts: [
          { name: 'Vocals', fixed: ['minh-an'] },
          { name: 'Electric guitar' },
          { name: 'Drums' },
        ],
      },
      {
        title: 'Giữ Lấy Làm Gì',
        artist: 'MONSTAR',
        recording: 'https://youtu.be/BYgzu_r_RmE',
        tone: 'A',
        proposer: 'm11',
        daysAgo: 3,
        parts: [
          { name: 'Vocals' },
          { name: 'Acoustic guitar' },
          { name: 'Cajon' },
        ],
      },
    ],
  },
];

const SHOW1_IDEAS: SongSpec[] = [
  IDEA('Lạ Lùng', 'Vũ.', 'https://youtu.be/F5tS5m86bOI', 'm01', 9, 'C'),
  IDEA(
    'Bước Qua Nhau',
    'Vũ.',
    'https://www.youtube.com/watch?v=Q3dktYAC1yM',
    'minh-an',
    8,
    'G',
  ),
  IDEA(
    'Có Em',
    'Madihu ft. Low G',
    'https://youtu.be/DcCISK3sCYg',
    'm13',
    6,
    'F',
  ),
  IDEA('Nàng Thơ', 'Hoàng Dũng', 'https://youtu.be/z-DwGSgez08', 'm14', 4),
  IDEA('Trốn Tìm', 'Đen ft. MTV', 'https://youtu.be/Ws-QlpSltr8', 'm02', 2),
  IDEA('Mất Kết Nối', 'Dương Domic', 'https://youtu.be/lRsaDQtYqAo', 'm06', 1),
];

/** What practice needs to know about a recording. Lengths are the studio versions'. */
interface Recording {
  sec: number;
  /** Key of the recording; the difference to the show key is what a singer has to know. */
  tone?: string;
  cues?: [label: string, atSec: number][];
}
const { cue } = demo;
const RECORDINGS: Record<string, Recording> = {
  'Tình Cờ': {
    sec: 232,
    tone: 'Bb',
    cues: [
      [cue.intro, 0],
      [`${cue.verse} 1`, 14],
      [cue.chorus, 52],
      [`${cue.verse} 2`, 91],
      [`${cue.chorus} 2`, 129],
      [cue.bridge, 167],
      [cue.outro, 205],
    ],
  },
  'Quá Lâu': { sec: 244, tone: 'G' },
  'Đừng Làm Trái Tim Anh Đau': {
    sec: 279,
    tone: 'Bb',
    cues: [
      [cue.intro, 0],
      [`${cue.verse} 1`, 21],
      [cue.preChorus, 63],
      [cue.chorus, 84],
      [`${cue.verse} 2`, 127],
      [`${cue.chorus} 2`, 172],
      [cue.bridge, 215],
      [cue.lastChorus, 236],
    ],
  },
  'Những Kẻ Mộng Mơ': { sec: 253 },
  'Phố Không Em': {
    sec: 286,
    tone: 'D',
    cues: [
      [cue.intro, 0],
      [cue.verse, 24],
      [cue.chorus, 88],
      [cue.solo, 152],
      [cue.keyChange, 196],
      [cue.outro, 262],
    ],
  },
  'Giữ Lấy Làm Gì': { sec: 200 },
  'Lạ Lùng': { sec: 261, tone: 'C' },
  'Bước Qua Nhau': { sec: 257, tone: 'G' },
  'Có Em': { sec: 217 },
  'Nàng Thơ': { sec: 254 },
  'Mất Kết Nối': { sec: 207 },
  'Tháng Tư Là Lời Nói Dối Của Em': { sec: 310, tone: 'F#m' },
  'Ngày Đầu Tiên': { sec: 208 },
  'Đi Để Trở Về': { sec: 202 },
  'Thanh Xuân': { sec: 220 },
};
/** How fast this club plays them, which is its own choice. Songs that are missing have no tempo yet. */
const SHOW_TEMPOS: Record<string, { tempo: number; meter?: Meter }> = {
  'Tình Cờ': { tempo: 92, meter: '4/4' },
  'Cho Anh Lang Thang': { tempo: 84, meter: '4/4' },
  'Quá Lâu': { tempo: 76, meter: '4/4' },
  'Đừng Làm Trái Tim Anh Đau': { tempo: 104, meter: '4/4' },
  'Về Ăn Cơm': { tempo: 88, meter: '4/4' },
  'Để Em Rời Xa': { tempo: 74, meter: '4/4' },
  'Những Kẻ Mộng Mơ': { tempo: 56, meter: '6/8' },
  'Phố Không Em': { tempo: 68, meter: '4/4' },
  'Giữ Lấy Làm Gì': { tempo: 118, meter: '4/4' },
  'Lạ Lùng': { tempo: 72, meter: '4/4' },
  'Bước Qua Nhau': { tempo: 80, meter: '4/4' },
  'Có Em': { tempo: 90, meter: '4/4' },
  'Nàng Thơ': { tempo: 63, meter: '6/8' },
  'Tháng Tư Là Lời Nói Dối Của Em': { tempo: 70, meter: '4/4' },
  'Ngày Đầu Tiên': { tempo: 122, meter: '4/4' },
  'Đi Để Trở Về': { tempo: 126, meter: '4/4' },
  'Thanh Xuân': { tempo: 96 },
};
/** The singers take turns on the verses and sing the rest together. Nobody sings the intro, a solo and the outro. */
const cuesOf = (title: string, parts: SongPart[]): SongCue[] => {
  const singers = [
    ...new Set(
      parts.filter((p) => isVoicePart(p.name)).flatMap((p) => p.memberIds),
    ),
  ];
  const singersOf = (label: string) => {
    if ([cue.intro, cue.solo, cue.outro].includes(label)) return [];
    if (!label.startsWith(cue.verse)) return singers;
    const turn = label.endsWith('2') ? 1 : 0;
    return singers.length > 0 ? [singers[turn % singers.length]] : [];
  };
  return (RECORDINGS[title]?.cues ?? []).map(([label, atSec]) => ({
    id: randomUUID(),
    label,
    atSec,
    memberIds: singersOf(label),
  }));
};

/** Lineup songs of shows 2 and 3 get three generated parts each (people chosen by capability, PRNG). */
const GENERIC_PARTS: Part[] = [
  'Vocals',
  'Acoustic guitar',
  'Electric guitar',
  'Bass',
  'Keyboard',
  'Drums',
  'Cajon',
  'Backing vocals',
];
const genericParts = (): PartSpec[] =>
  sample(GENERIC_PARTS, 3).map((name) => ({ name }));

const SHOW2_SECTIONS: { name: string; songs: SongSpec[] }[] = [
  {
    name: demo.acoustic.sections[0],
    songs: [
      {
        title: 'Tháng Tư Là Lời Nói Dối Của Em',
        artist: 'Hà Anh Tuấn',
        recording: 'https://www.youtube.com/watch?v=kdLfaZPrIHY',
        chart: true,
        tone: 'Em',
        proposer: 'president',
        daysAgo: 7,
        parts: [
          { name: 'Vocals', fixed: ['minh-an'] },
          { name: 'Acoustic guitar' },
        ],
      },
      {
        title: 'Ngày Đầu Tiên',
        artist: 'Đức Phúc',
        proposer: 'm12',
        daysAgo: 6,
        parts: genericParts(),
      },
    ],
  },
  {
    name: demo.acoustic.sections[1],
    songs: [
      {
        title: 'Đi Để Trở Về',
        artist: 'Soobin Hoàng Sơn',
        recording: 'https://www.youtube.com/watch?v=iy53wPnNCYU',
        chart: true,
        tone: 'C',
        proposer: 'm13',
        daysAgo: 5,
        parts: genericParts(),
      },
      {
        title: 'Thanh Xuân',
        artist: 'Da LAB',
        tone: 'Bm',
        proposer: 'm14',
        daysAgo: 4,
        parts: genericParts(),
      },
      {
        title: 'Lạ Lùng',
        artist: 'Vũ.',
        recording: 'https://youtu.be/F5tS5m86bOI',
        tone: 'C',
        proposer: 'm15',
        daysAgo: 3,
        parts: genericParts(),
      },
    ],
  },
];
const SHOW2_IDEAS: SongSpec[] = [
  IDEA('Nàng Thơ', 'Hoàng Dũng', null, 'm11', 2),
  IDEA('Bước Qua Nhau', 'Vũ.', null, 'm10', 1),
];

const SHOW3_SECTIONS: { name: string; songs: SongSpec[] }[] = [
  {
    name: demo.freshmen.sections[0],
    songs: [
      {
        title: 'Có Em',
        artist: 'Madihu ft. Low G',
        recording: 'https://youtu.be/DcCISK3sCYg',
        tone: 'F',
        proposer: 'president',
        daysAgo: 40,
        parts: genericParts(),
      },
      {
        title: 'Nàng Thơ',
        artist: 'Hoàng Dũng',
        recording: 'https://youtu.be/z-DwGSgez08',
        proposer: 'm02',
        daysAgo: 39,
        parts: genericParts(),
      },
    ],
  },
  {
    name: demo.freshmen.sections[1],
    songs: [
      {
        title: 'Bước Qua Nhau',
        artist: 'Vũ.',
        recording: 'https://www.youtube.com/watch?v=Q3dktYAC1yM',
        tone: 'G',
        proposer: 'm03',
        daysAgo: 38,
        parts: genericParts(),
      },
      {
        title: 'Trốn Tìm',
        artist: 'Đen ft. MTV',
        recording: 'https://youtu.be/Ws-QlpSltr8',
        proposer: 'm04',
        daysAgo: 37,
        parts: genericParts(),
      },
      {
        title: 'Mất Kết Nối',
        artist: 'Dương Domic',
        recording: 'https://youtu.be/lRsaDQtYqAo',
        proposer: 'm05',
        daysAgo: 36,
        parts: genericParts(),
      },
    ],
  },
];

/* ------------------------------------------------------------------------- */
/* Insert                                                                     */
/* ------------------------------------------------------------------------- */

/** Seeding deletes every row, so it never touches a club that real people use. */
async function assertDemoDatabase(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Not seeded: NODE_ENV is production, and the seed deletes every row. Start a real club with yarn club:create.',
    );
  }
  const googleAccounts = await prisma.user.count({
    where: { googleSub: { not: null } },
  });
  if (googleAccounts > 0) {
    throw new Error(
      'Not seeded: somebody signed in to this database with Google, and the seed deletes every row. Point DATABASE_URL at another file for the demo.',
    );
  }
}

async function clearAll(): Promise<void> {
  await prisma.session.deleteMany();
  await prisma.availabilitySlot.deleteMany();
  await prisma.rehearsal.deleteMany();
  await prisma.spaceSong.deleteMany();
  await prisma.spaceMember.deleteMany();
  await prisma.space.deleteMany();
  await prisma.member.deleteMany();
  await prisma.user.deleteMany();
  await prisma.workspace.deleteMany();
}

/** Parts for one song. Fixed people win; otherwise 1–2 people from the show whose capabilities match (Minh An is kept to his fixed parts). */
function buildParts(spec: SongSpec, showEmails: string[]): SongPart[] {
  const used = new Set<string>();
  return spec.parts.map((part) => {
    let memberEmails: string[] = [];
    if (part.gap) {
      memberEmails = [];
    } else if (part.fixed) {
      memberEmails = part.fixed.map(emailOf);
    } else {
      const candidates = showEmails.filter(
        (e) =>
          e !== emailOf('minh-an') &&
          capsOf(e).includes(part.name) &&
          !used.has(e),
      );
      memberEmails = sample(candidates, 1 + (rnd() < 0.4 ? 1 : 0));
    }
    memberEmails.forEach((e) => used.add(e));
    return {
      id: randomUUID(),
      name: partName(part.name),
      memberIds: memberEmails.map((e) => memberIdByEmail.get(e) ?? ''),
    };
  });
}

const memberIdByEmail = new Map<string, string>();

export interface ShowSpec {
  name: string;
  description: string;
  venue: string;
  cover: Cover;
  createdAt: Date;
  eventAt: Date;
  admins: string[]; // person keys (show admins)
  members: string[]; // person keys (plain show members)
  sections: { name: string; songs: SongSpec[] }[];
  ideas: SongSpec[];
  rehearsals: RehearsalSpec[];
  /** Out of 100 people on a song: how many said nothing, are learning, nearly there. The rest is ready. */
  practised?: [unsaid: number, learning: number, nearly: number];
  gear?: { by: Date; things: ThingSpec[] };
  polls?: PollSpec[];
}

/** A rehearsal whose time is being chosen, or with `of` another time that somebody suggests for one that is set. */
interface PollSpec {
  /** When the rehearsal that is set begins. The other facts are its own then. */
  of?: Date;
  minutes?: number;
  location?: string;
  songTitles?: string[];
  /** When the times were put up. */
  askedAt?: Date;
  times: {
    startsAt: Date;
    /** Person keys, all of people who are needed. */
    suggestedBy?: string;
    said: Partial<Record<RehearsalReply, string[]>>;
    /** Whoever told somebody who runs the show, and who wrote it down. */
    writtenDown?: { of: string; by: string };
  }[];
}

/** What somebody decided about one thing. The other instruments of the setlist are on the list without it. */
interface ThingSpec {
  name: string;
  /** Not from the setlist. */
  isAdded?: boolean;
  note?: string;
  atVenue?: boolean;
  /** Person key → answer. null = not answered yet. */
  bringers?: Record<string, GearAnswer | null>;
}

export interface RehearsalSpec {
  startsAt: Date;
  endsAt: Date;
  location: string;
  songTitles: string[];
  fullCast?: boolean;
  note?: string;
  previous?: { startsAt: Date; endsAt: Date; location: string };
  changedAt?: Date;
  createdBy?: string;
  /** Person key → answer. */
  replies?: Record<string, { reply: RehearsalReply; note?: string }>;
  /** Instead of `replies`: this share of the people who are called answered, most of them yes. */
  answered?: number;
}

/** Own dice, so practice data never changes who gets which part. */
const practice = mulberry32(7);
const answers = mulberry32(11);

/** What people answered to a rehearsal that is over. */
function rollAnswers(
  memberIds: string[],
  answered: number,
): { memberId: string; reply: RehearsalReply }[] {
  return memberIds.flatMap((memberId) => {
    if (answers() > answered) return [];
    const roll = answers();
    const reply = roll < 0.8 ? 'yes' : roll < 0.9 ? 'late' : 'no';
    return { memberId, reply };
  });
}

/** People on a lineup song report how ready they are; people like some ideas. Minh An's are fixed for the demo. */
async function seedTakes(
  songs: {
    id: string;
    spec: SongSpec;
    parts: SongPart[];
    section: number | null;
  }[],
  showEmails: string[],
  [unsaid, learning, nearly]: [number, number, number],
): Promise<void> {
  const minhAn = memberIdByEmail.get(emailOf('minh-an'))!;
  const data: Prisma.SongTakeCreateManyInput[] = [];
  for (const song of songs) {
    if (song.section === null) {
      for (const email of showEmails) {
        if (practice() > 0.35) continue;
        const memberId = memberIdByEmail.get(email)!;
        data.push({ songId: song.id, memberId, liked: true });
      }
      continue;
    }
    for (const memberId of new Set(song.parts.flatMap((p) => p.memberIds))) {
      if (memberId === minhAn) continue;
      const roll = practice() * 100;
      const readiness: Readiness | null =
        roll < unsaid
          ? null
          : roll < unsaid + learning
            ? 'learning'
            : roll < unsaid + learning + nearly
              ? 'nearly'
              : 'ready';
      if (readiness) data.push({ songId: song.id, memberId, readiness });
    }
    const mine = MINH_AN_TAKES[song.spec.title];
    if (mine && song.parts.some((p) => p.memberIds.includes(minhAn))) {
      data.push({ songId: song.id, memberId: minhAn, ...mine });
    }
  }
  await prisma.songTake.createMany({ data });
}
const MINH_AN_TAKES: Record<string, { readiness: Readiness; tone?: string }> = {
  'Tình Cờ': { readiness: 'nearly', tone: 'B' },
  'Quá Lâu': { readiness: 'ready' },
  'Đừng Làm Trái Tim Anh Đau': { readiness: 'learning' },
};

async function seedShow(
  spec: ShowSpec,
  workspaceId: string,
  spaceMemberKeys: string[],
): Promise<void> {
  const showEmails = spaceMemberKeys.map(emailOf);
  const adminEmails = new Set(spec.admins.map(emailOf));
  const membersOfShow = showEmails.map((email) => ({
    email,
    role: adminEmails.has(email) ? 'admin' : 'member',
  }));

  // Songs first (ids are needed by the lineup document).
  const songs: {
    id: string;
    spec: SongSpec;
    parts: SongPart[];
    section: number | null;
  }[] = [];
  const sections: LineupSection[] = [];
  spec.sections.forEach((section, si) => {
    const songIds: string[] = [];
    for (const songSpec of section.songs) {
      const id = randomUUID();
      songIds.push(id);
      songs.push({
        id,
        spec: songSpec,
        parts: buildParts(songSpec, showEmails),
        section: si,
      });
    }
    sections.push({ id: randomUUID(), name: section.name, songIds });
  });
  for (const ideaSpec of spec.ideas) {
    songs.push({
      id: randomUUID(),
      spec: ideaSpec,
      parts: buildParts(ideaSpec, showEmails),
      section: null,
    });
  }

  const space = await prisma.space.create({
    data: {
      workspaceId,
      name: spec.name,
      description: spec.description,
      venue: spec.venue,
      createdAt: spec.createdAt,
      eventAt: spec.eventAt,
      cover: json(spec.cover),
      lineup: json(sections),
      members: {
        create: membersOfShow.map((m) => ({
          memberId: memberIdByEmail.get(m.email)!,
          role: m.role,
        })),
      },
    },
  });

  for (const song of songs) {
    const proposerEmail = emailOf(song.spec.proposer);
    await prisma.spaceSong.create({
      data: {
        id: song.id,
        spaceId: space.id,
        title: song.spec.title,
        artist: song.spec.artist,
        dedupeKey: songDedupeKey(song.spec.title, song.spec.artist),
        recordingUrl: song.spec.recording ?? null,
        durationSec: RECORDINGS[song.spec.title]?.sec ?? null,
        recordingTone: RECORDINGS[song.spec.title]?.tone ?? null,
        cues: json(
          song.spec.recording ? cuesOf(song.spec.title, song.parts) : [],
        ),
        chartUrl: song.spec.chart
          ? `https://docs.google.com/document/d/${song.id.replace(/-/g, '').slice(0, 33)}`
          : null,
        tone: song.spec.tone ?? null,
        toneChange: song.spec.toneChange ?? null,
        tempo: SHOW_TEMPOS[song.spec.title]?.tempo ?? null,
        meter: SHOW_TEMPOS[song.spec.title]?.meter ?? null,
        notes: '',
        parts: json(song.parts),
        proposedById: memberIdByEmail.get(proposerEmail) ?? null,
        createdAt: new Date(NOW.getTime() - song.spec.daysAgo * DAY),
        updatedAt: new Date(NOW.getTime() - song.spec.daysAgo * DAY),
      },
    });
  }

  await seedTakes(songs, showEmails, spec.practised ?? [30, 25, 25]);

  const adminMemberId = memberIdByEmail.get(emailOf('president'))!;
  for (const r of spec.rehearsals) {
    const songIds = r.songTitles.map((title) => {
      const found = songs.find(
        (s) => s.spec.title === title && s.section !== null,
      );
      if (!found) throw new Error(`rehearsal song not in lineup: ${title}`);
      return found.id;
    });
    const called = calledMemberIds(
      { fullCast: r.fullCast ?? false, songIds },
      Object.fromEntries(songs.map((s) => [s.id, s.parts])),
      showEmails.map((email) => memberIdByEmail.get(email)!),
    );
    await prisma.rehearsal.create({
      data: {
        spaceId: space.id,
        startsAt: r.startsAt,
        endsAt: r.endsAt,
        location: r.location,
        note: r.note ?? '',
        fullCast: r.fullCast ?? false,
        songIds: json(r.fullCast ? [] : songIds),
        previous: r.previous
          ? json({
              startsAt: r.previous.startsAt.toISOString(),
              endsAt: r.previous.endsAt.toISOString(),
              location: r.previous.location,
            })
          : Prisma.DbNull,
        changedAt: r.changedAt ?? null,
        updatedById: r.createdBy
          ? (memberIdByEmail.get(emailOf(r.createdBy)) ?? null)
          : adminMemberId,
        replies: {
          create: r.answered
            ? rollAnswers(called, r.answered)
            : Object.entries(r.replies ?? {}).map(([key, answer]) => ({
                memberId: memberIdByEmail.get(emailOf(key))!,
                reply: answer.reply,
                note: answer.note ?? '',
              })),
        },
      },
    });
  }

  if (spec.gear) await seedGear(space.id, spec, spec.gear);
  await seedPolls(space.id, spec.polls ?? []);

  const lineupCount = sections.reduce((n, s) => n + s.songIds.length, 0);
  if (Object.keys(lineupNumbers(sections)).length !== lineupCount) {
    throw new Error(`lineup numbering broken for ${spec.name}`);
  }
}

async function seedGear(
  spaceId: string,
  { eventAt, venue }: ShowSpec,
  { by, things }: NonNullable<ShowSpec['gear']>,
): Promise<void> {
  const showDay = zonedParts(eventAt, TZ).ymd;
  await prisma.space.update({
    where: { id: spaceId },
    data: { gearBy: by, gearByFor: showDay },
  });
  for (const { name, isAdded, note, atVenue, bringers = {} } of things)
    await prisma.gearItem.create({
      data: {
        spaceId,
        name,
        key: gearKey(name),
        isAdded,
        note,
        atVenue: atVenue ? venue : null,
        bringers: {
          create: Object.entries(bringers).map(([key, answer]) => ({
            memberId: memberIdByEmail.get(emailOf(key))!,
            answer,
            answerFor: answer && showDay,
          })),
        },
      },
    });
}

async function seedPolls(spaceId: string, polls: PollSpec[]): Promise<void> {
  const memberId = (key: string) => memberIdByEmail.get(emailOf(key))!;
  for (const { of, songTitles = [], askedAt = NOW, times, ...facts } of polls) {
    const set = of
      ? await prisma.rehearsal.findFirstOrThrow({
          where: { spaceId, startsAt: of },
        })
      : null;
    const songs = await prisma.spaceSong.findMany({
      where: { spaceId, title: { in: songTitles } },
    });
    const starts = times.map((time) => time.startsAt.getTime());
    await prisma.rehearsalPoll.create({
      data: {
        ...facts,
        ...(set && { id: set.id, rehearsalId: set.id }),
        spaceId,
        state: set ? 'asked' : 'open',
        songIds: songTitles.map(
          (title) => songs.find((song) => song.title === title)!.id,
        ),
        answerBy: set ? '' : answerDay(starts, askedAt.getTime(), TZ),
        times: {
          create: times.map(
            ({ startsAt, suggestedBy, said, writtenDown: noted }) => ({
              startsAt,
              suggestedById: suggestedBy ? memberId(suggestedBy) : null,
              answers: {
                create: Object.entries(said).flatMap(([reply, keys]) =>
                  keys.map((key) => ({
                    memberId: memberId(key),
                    reply,
                    ...(noted?.of === key && {
                      setById: memberId(noted.by),
                      setByName: byKey.get(noted.by)?.name,
                    }),
                  })),
                ),
              },
            }),
          ),
        },
      },
    });
  }
}

/** Share of people who are usually free then, Monday first: evenings in the week, afternoons on Saturday and Sunday. */
const USUALLY_FREE = [0.3, 0.5, 0.35, 0.55, 0.85, 0.65, 0.45];
/** Nobody has reminded them yet, or there is no show for them. */
const NO_FREE_TIME = ['m05', 'm09', 'm12', 'm18', 'newcomer', 'invitee'];

/** Whole hours mostly, and some who come from class or from work in between. */
const EVENINGS: [string, string][] = [
  ['18:00', '22:00'],
  ['18:00', '21:00'],
  ['17:30', '21:00'],
  ['19:00', '22:00'],
];
const WEEKENDS: [string, string][] = [
  ['14:00', '17:00'],
  ['13:00', '22:00'],
  ['08:00', '12:00'],
  ['13:00', '18:00'],
];
/** Between two classes. */
const GAPS: [string, string][] = [
  ['07:00', '09:00'],
  ['10:00', '12:00'],
  ['13:00', '15:30'],
  ['15:00', '17:00'],
];

/**
 * Free time for the next two weeks. People have habits: who is free on a Friday mostly is so on the next one too. The
 * fourth week from this one on is one that nobody has filled in.
 */
async function seedAvailability(): Promise<void> {
  const habits = mulberry32(23);
  const classes = mulberry32(31);
  const oneOf = <T>(all: T[], share: number) =>
    all[Math.floor(share * all.length)];
  const data: Prisma.AvailabilitySlotCreateManyInput[] = [];
  const add = (key: string, day: number, [from, to]: [string, string]) => {
    data.push({
      memberId: memberIdByEmail.get(emailOf(key))!,
      startsAt: at(day, from),
      endsAt: at(day, to),
    });
  };
  // Minh An: evenings on five days, and once an hour that no whole one says.
  for (const day of [1, 5, 8, 11]) add('minh-an', day, ['18:00', '22:00']);
  add('minh-an', 3, ['17:30', '21:00']);

  for (const { key } of people) {
    if (key === 'minh-an' || NO_FREE_TIME.includes(key)) continue;
    const evening = oneOf(EVENINGS, habits());
    const weekend = oneOf(WEEKENDS, habits());
    const gap = {
      weekday: Math.floor(classes() * 5),
      hours: oneOf(GAPS, classes()),
    };
    const free = USUALLY_FREE.map((share) => habits() < share);
    for (let day = 1; day <= 14; day++) {
      const weekday = (zonedParts(at(day, '12:00'), TZ).weekday + 6) % 7;
      // The second week is not filled in by everybody yet.
      const marked = habits() < (day <= 7 ? 0.95 : 0.8);
      if (free[weekday] && marked)
        add(key, day, weekday < 5 ? evening : weekend);
      if (weekday === gap.weekday && marked) add(key, day, gap.hours);
    }
  }
  await prisma.availabilitySlot.createMany({ data });
}

async function seedJoinRequests(workspaceId: string): Promise<void> {
  for (const { email, name, capabilities, note, askedAt } of ASKING)
    await prisma.user.create({
      data: {
        email,
        name,
        createdAt: askedAt,
        lastLoginAt: NOW,
        joinRequests: {
          create: {
            workspaceId,
            capabilities: json(capabilities.map(partName)),
            note,
            createdAt: askedAt,
          },
        },
      },
    });
}

async function main(): Promise<void> {
  await assertDemoDatabase();
  await clearAll();

  // Club (the president creates it; the invite link is created after the president row exists).
  const workspace = await prisma.workspace.create({
    data: {
      name: demo.club,
      timezone: TZ,
      parts: json(DEFAULT_PARTS.en.map(partName)),
      aiAllowed: true,
      createdAt: joinedAt('president'),
    },
  });

  // People.
  const accounts = new Map<string, { userId: string; name: string }>();
  for (const p of people) {
    let userId: string | null = null;
    if (p.hasAccount) {
      const user = await prisma.user.create({
        data: {
          email: p.email,
          name: p.name,
          createdAt: joinedAt(p.key),
          lastLoginAt: NOW,
        },
      });
      userId = user.id;
      accounts.set(p.key, { userId, name: p.name });
    }
    const member = await prisma.member.create({
      data: {
        workspaceId: workspace.id,
        userId,
        email: p.email,
        role: p.clubRole,
        capabilities: json(p.capabilities.map(partName)),
        joinedAt: p.hasAccount ? joinedAt(p.key) : null,
        createdAt: p.hasAccount ? joinedAt(p.key) : NOW,
        invitedById: p.hasAccount
          ? null
          : memberIdByEmail.get(emailOf('president')),
      },
    });
    memberIdByEmail.set(p.email, member.id);
  }

  await prisma.workspace.update({
    where: { id: workspace.id },
    data: {
      inviteCode: 'lossless-demo-invite',
      inviteExpiresAt: new Date(NOW.getTime() + 14 * DAY),
      inviteCreatedById: memberIdByEmail.get(emailOf('president')),
      askCode: 'lossless-demo-ask',
      askOpen: true,
    },
  });
  await seedJoinRequests(workspace.id);

  // Shows. Person keys: show 1 = 18 people, show 2 = 8, show 3 = 9.
  const regular = (from: number, to: number) =>
    Array.from(
      { length: to - from + 1 },
      (_, i) => `m${String(from + i).padStart(2, '0')}`,
    );
  const show1Keys = ['president', 'coordinator', 'minh-an', ...regular(1, 15)];
  const show2Keys = ['president', 'minh-an', ...regular(10, 15)];
  const show3Keys = ['president', ...regular(1, 8)];

  const show1Rehearsals: RehearsalSpec[] = [
    {
      startsAt: at(-25, '19:00'),
      endsAt: at(-25, '20:30'),
      location: demo.clubRoom,
      songTitles: [],
      fullCast: true,
      note: demo.yearEnd.chooseSongs,
      answered: 0.8,
    },
    {
      startsAt: at(-17, '18:30'),
      endsAt: at(-17, '20:30'),
      location: demo.clubRoom,
      songTitles: [],
      fullCast: true,
      note: demo.yearEnd.together,
      answered: 0.75,
    },
    {
      startsAt: at(-10, '19:00'),
      endsAt: at(-10, '21:00'),
      location: demo.studio,
      songTitles: ['Tình Cờ', 'Cho Anh Lang Thang'],
      answered: 0.9,
    },
    {
      startsAt: at(-7, '14:00'),
      endsAt: at(-7, '17:00'),
      location: demo.studio,
      songTitles: ['Quá Lâu', 'Đừng Làm Trái Tim Anh Đau', 'Về Ăn Cơm'],
      answered: 0.85,
    },
    {
      startsAt: at(-5, '19:00'),
      endsAt: at(-5, '21:00'),
      location: demo.clubRoom,
      songTitles: ['Tình Cờ', 'Quá Lâu'],
      answered: 0.9,
    },
    {
      startsAt: at(2, '19:00'),
      endsAt: at(2, '21:00'),
      location: demo.clubRoom,
      songTitles: ['Tình Cờ', 'Cho Anh Lang Thang', 'Quá Lâu'],
      replies: {
        president: { reply: 'yes' },
        coordinator: { reply: 'yes' },
        m02: { reply: 'late', note: demo.yearEnd.late },
        m04: { reply: 'yes' },
      },
    },
    {
      startsAt: at(4, '18:30'),
      endsAt: at(4, '20:30'),
      location: demo.studio,
      songTitles: ['Đừng Làm Trái Tim Anh Đau', 'Về Ăn Cơm'],
      previous: {
        startsAt: at(3, '19:00'),
        endsAt: at(3, '21:00'),
        location: demo.clubRoom,
      },
      changedAt: new Date(NOW.getTime() - 2 * HOUR),
      createdBy: 'coordinator',
    },
    {
      startsAt: at(9, '14:00'),
      endsAt: at(9, '17:00'),
      location: demo.hall,
      songTitles: [],
      fullCast: true,
      note: demo.yearEnd.runThrough,
      replies: {
        president: { reply: 'yes' },
        m01: { reply: 'yes' },
        m07: { reply: 'no', note: demo.yearEnd.away },
      },
    },
    {
      startsAt: at(19, '18:00'),
      endsAt: at(19, '22:00'),
      location: demo.hall,
      songTitles: [],
      fullCast: true,
      note: demo.dressRehearsal,
    },
  ];

  await seedShow(
    {
      name: 'Tình Ca Tình Ta',
      description: demo.yearEnd.description,
      venue: demo.hall,
      cover: { ink: 'lacquer', motif: 'rays' },
      createdAt: at(-45, '20:05'),
      eventAt: at(21, '19:30'),
      admins: ['president', 'coordinator'],
      members: show1Keys.filter(
        (k) => !['president', 'coordinator'].includes(k),
      ),
      sections: SHOW1_SECTIONS,
      ideas: SHOW1_IDEAS,
      rehearsals: show1Rehearsals,
      // Partly decided: electric guitar and bass have nobody, and whoever was to bring the cajon can't.
      gear: {
        by: at(21, '16:00'),
        things: [
          {
            name: partName('Keyboard'),
            note: demo.gear.withStand,
            bringers: { coordinator: 'yes' },
          },
          {
            name: partName('Acoustic guitar'),
            bringers: { 'minh-an': null },
          },
          { name: partName('Cajon'), bringers: { m03: 'no' } },
          { name: partName('Drums'), atVenue: true },
          { name: demo.gear.amp, isAdded: true },
          {
            name: demo.gear.cables,
            isAdded: true,
            note: demo.gear.fourOfThem,
          },
        ],
      },
      polls: [
        // Two of the ten people have said nothing. The third time came later, so more of them still have to answer it.
        {
          minutes: 120,
          location: demo.studio,
          songTitles: ['Phố Không Em', 'Giữa Hòa Bình', 'Giữ Lấy Làm Gì'],
          times: [
            {
              startsAt: at(6, '19:00'),
              said: {
                yes: ['president', 'coordinator', 'minh-an', 'm01', 'm03'],
                late: ['m11', 'm14'],
                no: ['m15'],
              },
              writtenDown: { of: 'm11', by: 'coordinator' },
            },
            {
              startsAt: at(7, '14:00'),
              said: {
                yes: ['president', 'm01', 'm11', 'm15'],
                late: ['m03'],
                no: ['coordinator', 'minh-an', 'm14'],
              },
              writtenDown: { of: 'm11', by: 'coordinator' },
            },
            {
              startsAt: at(8, '19:00'),
              suggestedBy: 'm15',
              said: { yes: ['m15', 'coordinator'], no: ['m14'] },
            },
          ],
        },
        {
          of: at(9, '14:00'),
          times: [
            {
              startsAt: at(10, '14:00'),
              suggestedBy: 'm07',
              said: { yes: ['m07'] },
            },
          ],
        },
      ],
    },
    workspace.id,
    show1Keys,
  );

  await seedShow(
    {
      name: 'Acoustic Night',
      description: demo.acoustic.description,
      venue: demo.clubRoom,
      cover: { ink: 'jade', motif: 'moon' },
      createdAt: at(-24, '21:50'),
      eventAt: at(9, '20:00'),
      admins: ['president'],
      members: show2Keys.filter((k) => k !== 'president'),
      sections: SHOW2_SECTIONS,
      ideas: SHOW2_IDEAS,
      practised: [15, 20, 30],
      rehearsals: [
        {
          startsAt: at(-6, '19:30'),
          endsAt: at(-6, '21:00'),
          location: demo.clubRoom,
          songTitles: ['Tháng Tư Là Lời Nói Dối Của Em'],
          answered: 1,
        },
        {
          startsAt: at(-2, '19:30'),
          endsAt: at(-2, '21:30'),
          location: demo.clubRoom,
          songTitles: ['Ngày Đầu Tiên', 'Đi Để Trở Về', 'Thanh Xuân'],
          answered: 0.85,
        },
        {
          startsAt: at(2, '19:30'),
          endsAt: at(2, '21:00'),
          location: demo.clubRoom,
          songTitles: ['Tháng Tư Là Lời Nói Dối Của Em'],
        },
      ],
      // Once Minh An has said yes to the second time, nobody is missing and everybody needed can set it.
      polls: [
        {
          minutes: 90,
          location: demo.clubRoom,
          songTitles: ['Tháng Tư Là Lời Nói Dối Của Em', 'Lạ Lùng'],
          askedAt: at(-1, '20:00'),
          times: [
            {
              // Minh An has a rehearsal of the other show then.
              startsAt: at(4, '19:00'),
              said: { yes: ['president', 'm15'], no: ['m11', 'm14'] },
            },
            {
              startsAt: at(5, '19:30'),
              said: { yes: ['president', 'm14', 'm15'], late: ['m11'] },
            },
          ],
        },
      ],
    },
    workspace.id,
    show2Keys,
  );

  await seedShow(
    {
      name: demo.freshmen.name,
      description: demo.freshmen.description,
      venue: demo.mainHall,
      cover: { ink: 'turmeric', motif: 'birds' },
      createdAt: at(-62, '19:20'),
      eventAt: at(-30, '18:30'),
      admins: ['president'],
      members: show3Keys.filter((k) => k !== 'president'),
      sections: SHOW3_SECTIONS,
      ideas: [],
      practised: [8, 2, 15],
      rehearsals: [
        {
          startsAt: at(-38, '19:00'),
          endsAt: at(-38, '21:00'),
          location: demo.clubRoom,
          songTitles: ['Có Em', 'Bước Qua Nhau'],
          answered: 0.75,
        },
        {
          startsAt: at(-34, '19:00'),
          endsAt: at(-34, '21:00'),
          location: demo.clubRoom,
          songTitles: ['Có Em', 'Nàng Thơ'],
          answered: 0.8,
        },
        {
          startsAt: at(-33, '18:30'),
          endsAt: at(-33, '21:00'),
          location: demo.studio,
          songTitles: ['Trốn Tìm', 'Mất Kết Nối', 'Bước Qua Nhau'],
          answered: 0.85,
        },
        {
          startsAt: at(-31, '18:00'),
          endsAt: at(-31, '21:30'),
          location: demo.mainHall,
          songTitles: [],
          fullCast: true,
          note: demo.dressRehearsal,
          answered: 0.95,
        },
      ],
    },
    workspace.id,
    show3Keys,
  );

  const played = [SHOW1_SECTIONS, SHOW2_SECTIONS, SHOW3_SECTIONS].flat();
  for (const show of pastShows(
    at,
    played.flatMap((section) => section.songs),
  ))
    await seedShow(show, workspace.id, [...show.admins, ...show.members]);

  await seedAvailability();
  await seedAiRuns(prisma, workspace.id, { at, roll: mulberry32(5) });
  await seedHistory(prisma, workspace.id, accounts, { at, joinedAt, now: NOW });

  // Print the accounts.
  const signIns = people
    .filter(
      (p) =>
        p.key === 'president' ||
        p.key === 'coordinator' ||
        p.key === 'minh-an' ||
        p.key === 'newcomer' ||
        p.key === 'invitee',
    )
    .map((p) => ({
      email: p.email,
      name: p.hasAccount ? p.name : '(pending invite)',
      clubRole: p.clubRole,
      sign_in: p.hasAccount ? 'yes' : 'no, sees an invitation',
    }));
  console.log(
    `Seeded "${demo.club}" (${workspace.id}); invite link code: lossless-demo-invite, link for asking to join: lossless-demo-ask`,
  );
  console.log(
    'Accounts (Developer sign-in code: DEV_LOGIN_CODE, default lossify-dev):',
  );
  console.table(signIns);
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
