import { createHash } from 'node:crypto';
import { deleteMembers } from '../src/common/data-cleanup';
import { asJson } from '../src/common/json-columns';
import type { LineupSection, SongPart } from '../src/contracts/api';
import {
  DAY,
  HOUR,
  addDaysYmd,
  answerDay,
  calledMemberIds,
  gearKey,
  isVoicePart,
  peopleOnSong,
  songDedupeKey,
  todayYmd,
  zonedParts,
  zonedToInstant,
} from '../src/contracts/logic';
import type { Tx } from '../src/database/prisma.service';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client';
import { findClub, nameOf, run } from './clubs';
import {
  ADMIN,
  ADMIN_PARTS,
  ASKING,
  PEOPLE,
  SHOWS,
  SONGS,
} from './demo-club-data';
import type { DemoSong, Key, When } from './demo-club-data';

const USAGE = 'Usage: yarn club:demo "<club name or id>" [--remove] [--yes]';
/** Nobody can own an address here (RFC 2606), so nobody can ever sign in as one of these people. */
const AT_DEMO = '@demo.lossify.example';
/** A save online has five seconds there, but the copy here needs its time first. */
const PATIENCE = { maxWait: 20_000, timeout: 30_000 };

/** The same one each time, so that what was added can be found again, and never lands twice. */
function idFor(clubId: string, ...what: (string | number)[]): string {
  const hex = createHash('sha256')
    .update([clubId, ...what].join('\n'))
    .digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `8${hex.slice(13, 16)}`,
    `a${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

/** 0 to 99, always the same for the same words. */
const diceOf = (...what: (string | number)[]) =>
  createHash('sha256').update(what.join('\n')).digest().readUInt32BE(0) % 100;

/**
 * Fills a club with a season of shows to present Lossify with, and takes it out again. It only adds: what the club has stays
 * as it is, and nothing is said in the name of a real person but its one admin, who is put on some songs. Says first what it
 * would do; only `--yes` does it. Run from backend/.
 */
run(async (prisma, _env, args) => {
  const flags = args.filter((arg) => arg.startsWith('--'));
  const [wanted, ...rest] = args.filter((arg) => !arg.startsWith('--'));
  if (
    !wanted ||
    rest.length > 0 ||
    flags.some((flag) => !['--yes', '--remove'].includes(flag))
  )
    throw new Error(USAGE);
  const { id } = await findClub(prisma, wanted);
  const isSure = flags.includes('--yes');
  return flags.includes('--remove')
    ? remove(prisma, id, isSure)
    : add(prisma, id, isSure);
});

const showIds = (clubId: string) =>
  SHOWS.map(({ name }) => idFor(clubId, 'show', name));
/** Also of those whom an admin has declined or taken out of the club since. */
const accountIds = (clubId: string) =>
  [...Object.keys(PEOPLE), ...Object.keys(ASKING)].map((key) =>
    idFor(clubId, 'user', key),
  );

async function add(prisma: PrismaClient, clubId: string, isSure: boolean) {
  const club = await prisma.workspace.findUniqueOrThrow({
    where: { id: clubId },
    include: {
      members: { include: { user: true } },
      spaces: { select: { id: true, name: true } },
    },
  });
  const inDemo = await prisma.user.findMany({
    where: { email: { endsWith: AT_DEMO } },
    select: { id: true },
  });
  if (
    club.members.some((m) => m.email.endsWith(AT_DEMO)) ||
    club.spaces.some((s) => showIds(clubId).includes(s.id)) ||
    inDemo.some((u) => accountIds(clubId).includes(u.id))
  )
    throw new Error(
      `The demo is in ${nameOf(club)} already. Take it out first: yarn club:demo ${clubId} --remove`,
    );
  if (inDemo.length > 0)
    throw new Error(
      'The demo is in another club of this server, and it can be in one at a time. Take it out there first.',
    );
  const taken = club.spaces.filter((s) => SHOWS.some((d) => d.name === s.name));
  if (taken.length > 0)
    throw new Error(
      `${nameOf(club)} has a show of its own with the same name: ${taken.map((s) => s.name).join(', ')}. Nothing is added.`,
    );
  const admins = club.members.filter((m) => m.role === 'admin' && m.user);
  if (admins.length !== 1)
    throw new Error(
      `${nameOf(club)} has ${admins.length} admins who have signed in. The demo is made for a club with one.`,
    );
  const [admin] = admins;

  const songs = SHOWS.flatMap((s) => Object.values(s.sections).flat()).length;
  const what = [
    `${SHOWS.length} shows (${SHOWS.map((s) => s.name).join(', ')}) with ${songs} songs`,
    `${SHOWS.flatMap((s) => s.rehearsals).length} rehearsals, free time, answers and what to bring`,
    `${Object.keys(PEOPLE).length} invented people, and ${Object.keys(ASKING).length} who ask to join`,
  ];
  if (!isSure)
    return [
      `${nameOf(club)} would get:`,
      ...what.map((line) => `- ${line}`),
      `Its admin would be on some of the songs. What is in the club now stays as it is.`,
      `Nothing is added yet. To add it: yarn club:demo ${clubId} --yes`,
    ].join('\n');

  await prisma.$transaction(
    (tx) =>
      write(tx, {
        clubId,
        timezone: club.timezone,
        clubParts: club.parts as string[],
        admin: {
          id: admin.id,
          userId: admin.userId!,
          name: admin.user!.name,
          joinedAt: admin.joinedAt ?? admin.createdAt,
          hasParts: (admin.capabilities as string[]).length > 0,
        },
      }),
    PATIENCE,
  );
  return [
    `${nameOf(club)} has now:`,
    ...what.map((line) => `- ${line}`),
    `To take all of it out again: yarn club:demo ${clubId} --remove`,
  ].join('\n');
}

async function remove(prisma: PrismaClient, clubId: string, isSure: boolean) {
  const club = await prisma.workspace.findUniqueOrThrow({
    where: { id: clubId },
    include: { members: true },
  });
  const ids = club.members
    .filter((m) => m.email.endsWith(AT_DEMO))
    .map((m) => m.id);
  const inClub = { workspaceId: clubId, id: { in: showIds(clubId) } };
  const shows = await prisma.space.findMany({ where: inClub });
  const isDemo = { id: { in: accountIds(clubId) } };
  const accounts = await prisma.user.count({ where: isDemo });
  if (ids.length + shows.length + accounts === 0)
    return `The demo is not in ${nameOf(club)}. Nothing is removed.`;
  if (!isSure)
    return [
      `From ${nameOf(club)} would go: ${shows.length} shows (${shows.map((s) => s.name).join(', ')}), and ${accounts} invented people.`,
      'Everything in these shows goes too, also what real people have added there since.',
      `Of its admin: the free time from the demo, and what they sing and play if it still is ${ADMIN_PARTS.join(', ')}. All else stays.`,
      `Nothing is removed yet. It cannot be undone. To remove it: yarn club:demo ${clubId} --remove --yes`,
    ].join('\n');

  await prisma.$transaction(async (tx) => {
    const userIds = accountIds(clubId);
    await tx.clubEvent.deleteMany({
      where: {
        workspaceId: clubId,
        OR: [
          { actorId: { in: userIds } },
          { subjectId: { in: userIds } },
          { spaceId: { in: showIds(clubId) } },
        ],
      },
    });
    await tx.space.deleteMany({ where: inClub });
    await deleteMembers(tx, ids);
    await tx.user.deleteMany({ where: isDemo });
    // What the demo has said for the admin, unless they have changed it since.
    for (const m of club.members.filter((one) => one.role === 'admin')) {
      await tx.availabilitySlot.deleteMany({
        where: { memberId: m.id, id: { in: slotIds(clubId, ADMIN) } },
      });
      if (JSON.stringify(m.capabilities) === JSON.stringify(ADMIN_PARTS))
        await tx.member.update({
          where: { id: m.id },
          data: { capabilities: asJson([]) },
        });
    }
  }, PATIENCE);
  return `The demo is out of ${nameOf(club)}.`;
}

/* ------------------------------------------------------------------------- */
/* Free time                                                                  */
/* ------------------------------------------------------------------------- */

const WEEKS = 3;
const slotIds = (clubId: string, key: Key) =>
  Array.from({ length: WEEKS * 7 }, (_, day) =>
    idFor(clubId, 'slot', key, day),
  );
/** They have not marked anything yet. */
const NO_FREE_TIME = ['phuc', 'kien', 'yen'];
const EVENINGS = [
  ['18:00', '22:00'],
  ['18:30', '21:30'],
  ['19:00', '22:00'],
];
const WEEKENDS = [
  ['13:00', '18:00'],
  ['14:00', '22:00'],
  ['08:00', '12:00'],
];
/** Out of 100, Monday first: who is usually free then. */
const USUALLY = [35, 50, 60, 45, 55, 70, 75];

/* ------------------------------------------------------------------------- */
/* Writing                                                                    */
/* ------------------------------------------------------------------------- */

interface Place {
  clubId: string;
  timezone: string;
  clubParts: string[];
  admin: {
    id: string;
    userId: string;
    name: string;
    joinedAt: Date;
    hasParts: boolean;
  };
}

async function write(
  tx: Tx,
  { clubId, timezone, clubParts, admin }: Place,
): Promise<void> {
  const now = new Date();
  const today = todayYmd(timezone, now.getTime());
  const weekday = (zonedParts(now, timezone).weekday + 6) % 7;
  const monday = addDaysYmd(today, -weekday);
  const at = ([week, day]: When, hm: string) =>
    zonedToInstant(addDaysYmd(monday, week * 7 + day - 1), hm, timezone);
  const start = (when: When) => at(when, when[2]);
  const daysAgo = (days: number, hm: string) =>
    zonedToInstant(addDaysYmd(today, -days), hm, timezone);
  const evening = (key: Key) =>
    `${19 + (diceOf('hour', key) % 4)}:${10 + (diceOf('minute', key) % 50)}`;
  const id = (...what: (string | number)[]) => idFor(clubId, ...what);

  // Nobody is given a voice or an instrument that this club does not have on its list.
  const named = [...Object.values(PEOPLE), ...Object.values(ASKING)]
    .flatMap((p) => p.parts)
    .concat(ADMIN_PARTS);
  const unknown = [...new Set(named)].filter((p) => !clubParts.includes(p));
  if (unknown.length > 0)
    throw new Error(
      `The club has no ${unknown.join(', ')} on its list of voices and instruments. Nothing is added.`,
    );

  const keys = Object.keys(PEOPLE);
  const memberId = (key: Key) => {
    if (key === ADMIN) return admin.id;
    if (!(key in PEOPLE)) throw new Error(`Nobody in the demo is “${key}”.`);
    return id('member', key);
  };
  const joinedAt = (key: Key) => daysAgo(PEOPLE[key].joined, evening(key));

  await tx.user.createMany({
    data: [
      ...keys.map((key) => ({
        id: id('user', key),
        email: `${key}${AT_DEMO}`,
        name: PEOPLE[key].name,
        createdAt: joinedAt(key),
        lastLoginAt: now,
      })),
      ...Object.entries(ASKING).map(([key, { name, hoursAgo }]) => ({
        id: id('user', key),
        email: `${key}${AT_DEMO}`,
        name,
        createdAt: new Date(now.getTime() - hoursAgo * HOUR),
        lastLoginAt: now,
      })),
    ],
  });
  await tx.member.createMany({
    data: keys.map((key) => ({
      id: memberId(key),
      workspaceId: clubId,
      userId: id('user', key),
      email: `${key}${AT_DEMO}`,
      capabilities: asJson(PEOPLE[key].parts),
      joinedAt: joinedAt(key),
      createdAt: joinedAt(key),
    })),
  });
  await tx.joinRequest.createMany({
    data: Object.entries(ASKING).map(([key, { parts, note, hoursAgo }]) => ({
      id: id('request', key),
      workspaceId: clubId,
      userId: id('user', key),
      capabilities: asJson(parts),
      note,
      createdAt: new Date(now.getTime() - hoursAgo * HOUR),
    })),
  });
  if (!admin.hasParts)
    await tx.member.update({
      where: { id: admin.id },
      data: { capabilities: asJson(ADMIN_PARTS) },
    });

  const rows = {
    space: [] as Prisma.SpaceCreateManyInput[],
    spaceMember: [] as Prisma.SpaceMemberCreateManyInput[],
    song: [] as Prisma.SpaceSongCreateManyInput[],
    take: [] as Prisma.SongTakeCreateManyInput[],
    rehearsal: [] as Prisma.RehearsalCreateManyInput[],
    reply: [] as Prisma.RehearsalReplyCreateManyInput[],
    gear: [] as Prisma.GearItemCreateManyInput[],
    bringer: [] as Prisma.GearBringerCreateManyInput[],
    poll: [] as Prisma.RehearsalPollCreateManyInput[],
    time: [] as Prisma.PollTimeCreateManyInput[],
    answer: [] as Prisma.PollAnswerCreateManyInput[],
  };
  /** When somebody has said that they can come: their free time must not say otherwise. */
  const comes = new Map<Key, { from: Date; to: Date }[]>();

  for (const show of SHOWS) {
    const spaceId = id('show', show.name);
    const songId = (title: string) => id('song', show.name, title);
    const planned = start(show.planned);
    const eventAt = start(show.at);
    const isOver = eventAt < now;
    const entries = Object.values(show.sections).flat();
    const inShow = [
      ...new Set([
        ...show.runBy,
        ...entries.flatMap((entry) => Object.values(entry.cast).flat()),
        ...(show.alsoIn ?? []),
      ]),
    ];
    const keyOf = new Map(inShow.map((key) => [memberId(key), key]));

    const lineup: LineupSection[] = Object.entries(show.sections).map(
      ([name, songs]) => ({
        id: id('section', show.name, name),
        name,
        songIds: songs.map(({ song }) => songId(song)),
      }),
    );
    rows.space.push({
      id: spaceId,
      workspaceId: clubId,
      name: show.name,
      description: show.about,
      venue: show.venue,
      cover: asJson(show.cover),
      eventAt,
      lineup: asJson(lineup),
      createdAt: planned,
      ...(show.gear && {
        gearBy: at(show.at, show.gear.by),
        gearByFor: zonedParts(eventAt, timezone).ymd,
      }),
    });
    for (const key of inShow)
      rows.spaceMember.push({
        spaceId,
        memberId: memberId(key),
        role: show.runBy.includes(key) ? 'admin' : 'member',
        createdAt: planned,
      });

    const partsById: Record<string, SongPart[]> = {};
    const factsOf = (title: keyof typeof SONGS) => {
      const { artist, video, sec, sheet, recorded, tempo, meter }: DemoSong =
        SONGS[title];
      return {
        id: songId(title),
        spaceId,
        title,
        artist,
        dedupeKey: songDedupeKey(title, artist),
        recordingUrl: `https://www.youtube.com/watch?v=${video}`,
        durationSec: sec,
        chartUrl: sheet ?? null,
        recordingTone: recorded ?? null,
        tempo: tempo ?? null,
        meter: meter ?? null,
      };
    };
    entries.forEach(({ song, tone, to, note, cast }, i) => {
      const parts: SongPart[] = Object.entries(cast).map(([name, people]) => ({
        id: id('part', show.name, song, name),
        name,
        memberIds: people.map(memberId),
      }));
      partsById[songId(song)] = parts;
      const addedAt = new Date(planned.getTime() + (i + 1) * 7 * HOUR);
      const singers = parts.filter((p) => isVoicePart(p.name));
      const { marks = [] }: DemoSong = SONGS[song];
      rows.song.push({
        ...factsOf(song),
        tone: tone ?? null,
        toneChange: to ?? null,
        notes: note ?? '',
        parts: asJson(parts),
        cues: asJson(
          marks.map(([atSec, label]) => ({
            id: id('mark', show.name, song, atSec),
            label,
            atSec,
            memberIds: whoSings(label, singers),
          })),
        ),
        proposedById: memberId(show.runBy[i % show.runBy.length]),
        createdAt: addedAt,
        updatedAt: addedAt,
      });
      for (const person of peopleOnSong(parts)) {
        const key = keyOf.get(person)!;
        const roll = diceOf('ready', show.name, song, key);
        const [unsaid, learning, nearly] = show.practised;
        if (roll < unsaid) continue;
        rows.take.push({
          songId: songId(song),
          memberId: person,
          readiness:
            roll < unsaid + learning
              ? 'learning'
              : roll < unsaid + learning + nearly
                ? 'nearly'
                : 'ready',
        });
      }
    });
    for (const [i, { song, by, likes }] of (show.ideas ?? []).entries()) {
      const createdAt = daysAgo(6 - i * 2, evening(by));
      rows.song.push({
        ...factsOf(song),
        parts: asJson([]),
        proposedById: memberId(by),
        createdAt,
        updatedAt: createdAt,
      });
      for (const key of likes)
        rows.take.push({
          songId: songId(song),
          memberId: memberId(key),
          liked: true,
        });
    }

    for (const [i, r] of show.rehearsals.entries()) {
      const rehearsalId = id('rehearsal', show.name, i);
      const startsAt = start(r.at);
      const endsAt = at(r.at, r.at[3]!);
      const songIds = (r.songs ?? []).map(songId);
      const lost = songIds.find((one) => !(one in partsById));
      if (lost) throw new Error(`A rehearsal of ${show.name} has a lost song.`);
      const fullCast = !r.songs;
      rows.rehearsal.push({
        id: rehearsalId,
        spaceId,
        startsAt,
        endsAt,
        location: r.place,
        note: r.note ?? '',
        fullCast,
        songIds: asJson(songIds),
        updatedById: memberId(show.runBy[0]),
        createdAt: new Date(
          Math.min(startsAt.getTime() - 5 * DAY, now.getTime() - DAY),
        ),
      });
      const late = r.late ?? {};
      for (const person of calledMemberIds({ fullCast, songIds }, partsById, [
        ...keyOf.keys(),
      ])) {
        const key = keyOf.get(person)!;
        // Their own answers are the admin's to give, live in the presentation.
        if (key === ADMIN) continue;
        const reply = r.no?.includes(key)
          ? 'no'
          : key in late
            ? 'late'
            : !r.yes || r.yes.includes(key)
              ? 'yes'
              : null;
        // One that is ahead without a list has no answers yet.
        if (!reply || (!r.yes && !r.no && !r.late && startsAt > now)) continue;
        rows.reply.push({
          rehearsalId,
          memberId: person,
          reply,
          note: reply === 'late' ? late[key] : '',
        });
        if (reply !== 'no' && endsAt > now)
          comes.set(key, [
            ...(comes.get(key) ?? []),
            { from: startsAt, to: endsAt },
          ]);
      }
    }

    for (const [i, thing] of (show.gear?.things ?? []).entries()) {
      const itemId = id('gear', show.name, thing.name);
      rows.gear.push({
        id: itemId,
        spaceId,
        name: thing.name,
        key: gearKey(thing.name),
        isAdded: thing.isAdded ?? false,
        note: thing.note ?? '',
        atVenue: thing.atVenue ? show.venue : null,
        createdAt: new Date(planned.getTime() + DAY + i * 60_000),
      });
      for (const [key, answer] of Object.entries(thing.bringers ?? {}))
        rows.bringer.push({
          itemId,
          memberId: memberId(key),
          answer,
          answerFor: answer && zonedParts(eventAt, timezone).ymd,
        });
    }

    if (show.poll && !isOver) {
      const { minutes, place, songs, times } = show.poll;
      const pollId = id('poll', show.name);
      const starts = times.map((time) => start(time.at).getTime());
      rows.poll.push({
        id: pollId,
        spaceId,
        state: 'open',
        minutes,
        location: place,
        songIds: asJson(songs.map(songId)),
        answerBy: answerDay(starts, now.getTime(), timezone),
      });
      times.forEach(({ said }, i) => {
        const timeId = id('time', show.name, i);
        rows.time.push({ id: timeId, pollId, startsAt: new Date(starts[i]) });
        for (const [reply, people] of Object.entries(said))
          for (const key of people)
            rows.answer.push({ timeId, memberId: memberId(key), reply });
      });
    }
  }

  await tx.space.createMany({ data: rows.space });
  await tx.spaceMember.createMany({ data: rows.spaceMember });
  await tx.spaceSong.createMany({ data: rows.song });
  await tx.songTake.createMany({ data: rows.take });
  await tx.rehearsal.createMany({ data: rows.rehearsal });
  await tx.rehearsalReply.createMany({ data: rows.reply });
  await tx.gearItem.createMany({ data: rows.gear });
  await tx.gearBringer.createMany({ data: rows.bringer });
  await tx.rehearsalPoll.createMany({ data: rows.poll });
  await tx.pollTime.createMany({ data: rows.time });
  await tx.pollAnswer.createMany({ data: rows.answer });

  const hasFreeTime = await tx.availabilitySlot.count({
    where: { memberId: admin.id, endsAt: { gt: now } },
  });
  const slots: Prisma.AvailabilitySlotCreateManyInput[] = [];
  for (const key of [...keys, ...(hasFreeTime ? [] : [ADMIN])]) {
    const ids = slotIds(clubId, key);
    for (let day = 0; day < WEEKS * 7; day++) {
      const when: When = [0, day + 1, ''];
      const weekend = day % 7 > 4;
      const usual = weekend
        ? WEEKENDS[diceOf('weekend', key) % WEEKENDS.length]
        : EVENINGS[diceOf('evening', key) % EVENINGS.length];
      const ymd = zonedParts(at(when, '12:00'), timezone).ymd;
      const busy = (comes.get(key) ?? []).filter(
        ({ from }) => zonedParts(from, timezone).ymd === ymd,
      );
      const isFree =
        !NO_FREE_TIME.includes(key) &&
        diceOf('free', key, day % 7) < USUALLY[day % 7] &&
        // Not everybody has filled in the weeks after this one.
        diceOf('filled', key, Math.floor(day / 7)) < 100 - day;
      if (!isFree && busy.length === 0) continue;
      const hours = isFree
        ? [{ from: at(when, usual[0]), to: at(when, usual[1]) }, ...busy]
        : busy;
      const startsAt = new Date(Math.min(...hours.map((h) => +h.from)));
      const endsAt = new Date(Math.max(...hours.map((h) => +h.to)));
      if (endsAt <= now) continue;
      slots.push({
        id: ids[day],
        memberId: memberId(key),
        startsAt,
        endsAt,
      });
    }
  }
  await tx.availabilitySlot.createMany({ data: slots });

  await tx.clubEvent.createMany({
    data: [
      ...keys.map((key) => ({
        id: id('event', 'joined', key),
        workspaceId: clubId,
        kind: 'member-joined',
        actorId: id('user', key),
        actorName: PEOPLE[key].name,
        via: 'link',
        createdAt: joinedAt(key),
      })),
      // Added by whoever runs this, and now: that is what the history is for.
      ...SHOWS.map(({ name }) => ({
        id: id('event', 'show', name),
        workspaceId: clubId,
        kind: 'show-created',
        actorId: admin.userId,
        actorName: admin.name,
        subject: name,
        spaceId: id('show', name),
        createdAt: now,
      })),
    ],
  });
}

/** Rap is for whoever raps, a verse for one singer after the other, and the chorus for all who sing. */
function whoSings(label: string, voices: SongPart[]): string[] {
  if (/^(Intro|Outro|Dạo nhạc)/.test(label)) return [];
  const of = (name: string) =>
    voices.filter((p) => p.name === name).flatMap((p) => p.memberIds);
  const lead = of('Hát chính');
  if (label.startsWith('Rap')) return of('Rap');
  if (label.startsWith('Verse')) {
    const turn = Number(label.split(' ')[1] ?? 1) - 1;
    return lead.length > 0 ? [lead[turn % lead.length]] : [];
  }
  return [...new Set([...lead, ...of('Hát bè')])];
}
