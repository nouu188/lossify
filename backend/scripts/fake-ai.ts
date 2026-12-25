import { WEEKDAYS } from '../src/contracts/logic';
import {
  lastQuestion,
  startFakeAnthropic,
  toolResults,
} from '../test/helpers/fake-anthropic';
import type { FakeReply, FakeRequest } from '../test/helpers/fake-anthropic';

/*
 * A scripted stand-in for the Claude API, to show Lossify AI without a key. There is no model in it: it knows
 * four questions in Vietnamese and English, asks for the same tools a model would, and fills their results into fixed
 * sentences.
 *
 *   npx tsx scripts/fake-ai.ts
 *   AI_BASE_URL=http://127.0.0.1:4010 ANTHROPIC_API_KEY=demo yarn start:dev
 */

interface SongRef {
  song: string;
  title: string;
  artist?: string;
}
interface MySong extends SongRef {
  key?: string;
  myParts: string[];
  iSaidIAm: string;
}
interface MySchedule {
  shows: {
    name: string;
    date: string;
    mySongs: MySong[];
    myNextRehearsals: { when: string; place: string }[];
  }[];
}
interface Show {
  sections: { songs: SongRef[] }[];
}
interface Time {
  when: string;
  free: number;
  missing: string[];
}
interface Times {
  minutes: number;
  peopleNeeded: number;
  bestTimes: Time[];
}
interface Check {
  name: string;
  partsNobodyIsOn: (SongRef & { part: string })[];
  songsWithoutKey: SongRef[];
  songsNotInAnUpcomingRehearsal: SongRef[];
}

/** Ends with the text, in small pieces like a model writes. */
const say = (...lines: string[]): FakeReply => ({
  text: lines.join('\n').match(/\S+\s*/g) ?? [],
  delayMs: 35,
});
const use = (name: string, input: object = {}): FakeReply => ({
  tools: [{ name, input }],
});
const list = (items: string[]) => items.map((item) => `- ${item}`).join('\n');

const titles = (songs: SongRef[]) => songs.map((s) => s.title).join(', ');

const en = {
  asks: {
    add: /^add ["“]?(.+?)["”]? to\b/i,
    practise: /practi[sc]e/i,
    meet: /\bmeet\b/i,
    open: /\b(open|missing)\b/i,
  },
  known: 'This song is already in the show, so there is nothing to add.',
  prepared: (song: string) =>
    `I prepared a suggestion to add ${song} to the song ideas. Nothing has changed yet: check it and press Apply if it is right.`,
  noPart: 'You are not on a part in any upcoming show yet.',
  allReady: (show: string) =>
    `You said you are ready for all your songs in ${show}.`,
  notReady: (show: string, date: string) =>
    `For ${show} (${date}), these songs are not marked as ready yet:`,
  mySong: ({ title, myParts, key }: MySong) =>
    `${title}: ${myParts.join(', ')}${key ? `, in ${key}` : ''}`,
  next: (when: string, place: string) =>
    `Your next rehearsal is ${when}, ${place}.`,
  nobodyFree: 'Nobody has marked free time in the next two weeks.',
  best: (song: string | undefined, minutes: number) =>
    `Best times for ${song ?? 'the whole cast'}, ${minutes} minutes:`,
  time: ({ when, free, missing }: Time, needed: number) => {
    const names = missing.slice(0, 4).join(', ');
    const more = missing.length > 4 ? ' and others' : '';
    return `${when}: ${free} of ${needed} free${names ? `, without ${names}${more}` : ''}`;
  },
  open: (check: Check) => [
    `Still open in ${check.name}:`,
    list([
      `Parts nobody is on: ${check.partsNobodyIsOn.map((p) => `${p.part} in ${p.title}`).join(', ') || 'none'}`,
      `Songs without a key: ${titles(check.songsWithoutKey) || 'none'}`,
      `Songs in no upcoming rehearsal: ${titles(check.songsNotInAnUpcomingRehearsal) || 'none'}`,
    ]),
  ],
  help: [
    'This is a scripted demo, not a real AI. It only knows these questions:',
    list([
      'What should I practise?',
      'When can everyone meet for a song?',
      'Add Bài Này Chill Phết to song ideas',
      'What is still open in this show?',
    ]),
  ],
};

/** "Sat 2026-12-26 19:00-21:00", as the tools write it → "T7 26/12, 19:00–21:00" */
const viDate = (when: string) =>
  when.replace(
    /^(\w{3}) \d{4}-(\d\d)-(\d\d) ([\d:]+)(?:-([\d:]+))?/,
    (_all, day: string, month: string, date: string, from: string, to = '') =>
      `${day === 'Sun' ? 'CN' : `T${WEEKDAYS.indexOf(day) + 1}`} ${Number(date)}/${Number(month)}, ${from}${to && `–${to}`}`,
  );
const vi: typeof en = {
  asks: {
    add: /^thêm ["“]?(.+?)["”]? vào(?!\p{L})/iu,
    practise: /tập (bài )?(gì|nào)/i,
    meet: /rảnh|gặp nhau|tập chung/i,
    open: /(còn|đang) thiếu|chưa xong/i,
  },
  known: 'Chương trình đã có bài này nên không cần thêm nữa.',
  prepared: (song) =>
    `Đã chuẩn bị gợi ý thêm ${song} vào Đề xuất. Chưa có gì thay đổi. Xem lại, đúng ý thì chọn Áp dụng.`,
  noPart: 'Bạn chưa có bài nào trong các chương trình sắp tới.',
  allReady: (show) => `Bạn đã thuộc mọi bài của mình trong ${show}.`,
  notReady: (show, date) =>
    `Trong ${show} (${viDate(date)}), bạn chưa thuộc những bài này:`,
  mySong: ({ title, myParts, key }) =>
    `${title}: ${myParts.join(', ')}${key ? `, tông ${key}` : ''}`,
  next: (when, place) => `Buổi tập tới: ${viDate(when)}, ${place}.`,
  nobodyFree: '2 tuần tới chưa ai điền giờ rảnh.',
  best: (song, minutes) =>
    `Giờ nhiều người rảnh nhất cho ${song ?? 'cả chương trình'}, ${minutes} phút:`,
  time: ({ when, free, missing }, needed) => {
    const names = missing.slice(0, 4).join(', ');
    const more = missing.length > 4 ? ' và người khác' : '';
    return `${viDate(when)}: ${free}/${needed} người rảnh${names ? `, vắng ${names}${more}` : ''}`;
  },
  open: (check) => [
    `${check.name} còn thiếu:`,
    list([
      `Vị trí chưa có người: ${check.partsNobodyIsOn.map((p) => `${p.part} trong ${p.title}`).join(', ') || 'không có'}`,
      `Bài chưa có tông: ${titles(check.songsWithoutKey) || 'không có'}`,
      `Bài chưa có lịch tập: ${titles(check.songsNotInAnUpcomingRehearsal) || 'không có'}`,
    ]),
  ],
  help: [
    'Đây là bản chạy thử theo kịch bản, không phải AI thật. Bản này chỉ biết những câu hỏi sau:',
    list([
      'Tôi nên tập bài nào?',
      'Khi nào mọi người cùng rảnh?',
      'Thêm Bài Này Chill Phết vào Đề xuất',
      'Chương trình này còn thiếu gì?',
    ]),
  ],
};

/** The language of the question; when it is none of the known ones, the language the app is in. */
function wordsFor(question: string, raw: string): typeof en {
  const knows = (words: typeof en) =>
    Object.values(words.asks).some((pattern) => pattern.test(question));
  const appIsVietnamese = raw.lastIndexOf('The app is in Vietnamese.');
  const appIsEnglish = raw.lastIndexOf('The app is in English.');
  const [first, second] = appIsVietnamese > appIsEnglish ? [vi, en] : [en, vi];
  return !knows(first) && knows(second) ? second : first;
}

function answer({ body, raw }: FakeRequest): FakeReply {
  const question = lastQuestion(body.messages);
  const t = wordsFor(question, raw);
  const results = toolResults(body.messages);
  const failed = results.find((r) => r.isError)?.result as
    { error: string } | undefined;
  if (failed?.error.startsWith('This song is already in the show'))
    return say(t.known);
  if (failed) return say(failed.error);
  const found = <T>(tool: string) =>
    results.find((r) => r.name === tool)?.result as T | undefined;

  const wanted = t.asks.add.exec(question)?.[1];
  if (wanted) {
    if (found('propose_song')) return say(t.prepared(wanted));
    const songs = found<{ songs: SongRef[] }>('search_songs')?.songs;
    if (!songs) return use('search_songs', { query: wanted });
    const known = songs[0];
    return use('propose_song', {
      title: known?.title ?? wanted,
      ...(known ? { copy_from: known.song } : {}),
    });
  }

  if (t.asks.practise.test(question)) {
    const mine = found<MySchedule>('get_my_schedule');
    if (!mine) return use('get_my_schedule');
    const show = mine.shows.find((s) => s.mySongs.length > 0);
    if (!show) return say(t.noPart);
    const open = show.mySongs.filter((s) => s.iSaidIAm !== 'ready');
    if (open.length === 0) return say(t.allReady(show.name));
    const next = show.myNextRehearsals[0];
    return say(
      t.notReady(show.name, show.date),
      list(open.map(t.mySong)),
      ...(next ? [t.next(next.when, next.place)] : []),
    );
  }

  if (t.asks.meet.test(question)) {
    const show = found<Show>('get_show');
    if (!show) return use('get_show');
    const times = found<Times>('find_times');
    const song = show.sections
      .flatMap((s) => s.songs)
      .find((s) => question.toLowerCase().includes(s.title.toLowerCase()));
    if (!times) {
      const songs = song ? { songs: [song.song] } : {};
      return use('find_times', { ...songs, minutes: 120 });
    }
    if (times.bestTimes.length === 0) return say(t.nobodyFree);
    return say(
      t.best(song?.title, times.minutes),
      list(
        times.bestTimes
          .slice(0, 3)
          .map((time) => t.time(time, times.peopleNeeded)),
      ),
    );
  }

  if (t.asks.open.test(question)) {
    const check = found<Check>('check_show');
    return check ? say(...t.open(check)) : use('check_show');
  }

  return say(...t.help);
}

async function main() {
  const port = Number(process.env.PORT ?? 4010);
  const { url } = await startFakeAnthropic(answer, {
    port,
    model: 'scripted-demo',
  });
  console.log(`Scripted stand-in for the Claude API on ${url}`);
  console.log('This is NOT a model: it knows a few demo questions by heart.');
}

void main();
