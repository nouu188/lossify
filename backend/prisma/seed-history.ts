import { randomUUID } from 'node:crypto';
import type { ClubEventDto, ClubEventKind } from '../src/contracts/api';
import { HOUR } from '../src/contracts/logic';
import type { PrismaClient } from '../src/generated/prisma/client';
import { demo } from './seed-texts';

interface Entry {
  kind: ClubEventKind;
  /** Person key. */
  by: string;
  /** The key of the person it is about. */
  who?: string;
  when: Date;
  /** The name of a show, or of somebody who has no account any more. */
  subject?: string;
  spaceId?: string;
  changes?: ClubEventDto['changes'];
  count?: number;
  via?: 'link' | 'email';
}

/** What the demo club's admins did until today. It fits the people and shows that seed.ts creates. */
export async function seedHistory(
  prisma: PrismaClient,
  workspaceId: string,
  accounts: Map<string, { userId: string; name: string }>,
  time: {
    at: (days: number, hm: string) => Date;
    joinedAt: (key: string) => Date;
    now: Date;
  },
): Promise<void> {
  const { at, joinedAt, now } = time;
  const spaces = await prisma.space.findMany({ where: { workspaceId } });
  const show = (name: string) => {
    const space = spaces.find((s) => s.name === name);
    if (!space) throw new Error(`history of an unknown show: ${name}`);
    return space;
  };
  const about = (name: string) => ({ subject: name, spaceId: show(name).id });
  const freshmen = about(demo.freshmen.name);
  const yearEnd = about('Tình Ca Tình Ta');
  const acoustic = about('Acoustic Night');
  const firstNight = about('Đêm Đầu Tiên');
  const smallStage = about('Sân Khấu Nhỏ');
  const seeYou = about('Hẹn Gặp Lại');
  const openMic = { subject: demo.openMic, spaceId: randomUUID() };
  const byEmail = new Set(['coordinator', 'm01', 'm02', 'm03', 'm04']);

  const entries: Entry[] = [
    { kind: 'club-started', by: 'president', when: at(-330, '20:15') },
    { kind: 'invite-on', by: 'president', when: at(-330, '20:18') },
    {
      kind: 'members-added',
      by: 'president',
      when: at(-329, '09:10'),
      count: byEmail.size,
    },
    ...[...accounts.keys()]
      .filter((key) => key !== 'president')
      .map((key): Entry => ({
        kind: 'member-joined',
        by: key,
        when: joinedAt(key),
        via: byEmail.has(key) ? 'email' : 'link',
      })),
    { kind: 'parts-changed', by: 'president', when: at(-290, '21:30') },
    {
      kind: 'show-created',
      by: 'president',
      when: at(-275, '20:30'),
      ...firstNight,
    },
    {
      kind: 'club-renamed',
      by: 'president',
      when: at(-205, '10:02'),
      changes: [
        {
          field: 'name',
          before: demo.oldClub,
          after: demo.club,
        },
      ],
    },
    {
      kind: 'member-joined',
      by: 'm16',
      when: at(-198, '19:12'),
      via: 'link',
    },
    {
      kind: 'show-created',
      by: 'president',
      when: at(-182, '19:48'),
      ...smallStage,
    },
    {
      kind: 'show-admin-added',
      by: 'president',
      when: at(-182, '19:55'),
      who: 'coordinator',
      spaceId: smallStage.spaceId,
    },
    {
      kind: 'admin-added',
      by: 'president',
      when: at(-150, '20:44'),
      who: 'm01',
    },
    // Came back later: see his entry in joinedAt().
    { kind: 'member-left', by: 'm16', when: at(-131, '23:20') },
    {
      kind: 'show-created',
      by: 'm01',
      when: at(-95, '18:55'),
      spaceId: seeYou.spaceId,
      // Its name at that time.
      subject: demo.seeYou.oldName,
    },
    {
      kind: 'show-admin-added',
      by: 'm01',
      when: at(-94, '09:30'),
      who: 'coordinator',
      spaceId: seeYou.spaceId,
    },
    {
      kind: 'show-changed',
      by: 'coordinator',
      when: at(-71, '21:14'),
      ...seeYou,
      changes: [
        { field: 'name', before: demo.seeYou.oldName, after: seeYou.subject },
        {
          field: 'date',
          before: at(-56, '19:00').toISOString(),
          after: show(seeYou.subject).eventAt.toISOString(),
        },
      ],
    },
    {
      kind: 'show-admin-removed',
      by: 'president',
      when: at(-63, '22:08'),
      who: 'm01',
      spaceId: seeYou.spaceId,
    },
    {
      kind: 'admin-removed',
      by: 'president',
      when: at(-63, '22:10'),
      who: 'm01',
    },
    {
      kind: 'show-created',
      by: 'president',
      when: at(-62, '19:20'),
      ...freshmen,
    },
    {
      kind: 'show-changed',
      by: 'president',
      when: at(-52, '08:35'),
      ...freshmen,
      changes: [
        {
          field: 'venue',
          before: demo.yard,
          after: show(demo.freshmen.name).venue,
        },
      ],
    },
    {
      kind: 'show-created',
      by: 'president',
      when: at(-45, '20:05'),
      ...yearEnd,
    },
    {
      kind: 'show-admin-added',
      by: 'president',
      when: at(-45, '20:12'),
      who: 'coordinator',
      spaceId: yearEnd.spaceId,
    },
    {
      kind: 'show-created',
      by: 'president',
      when: at(-38, '12:15'),
      ...openMic,
    },
    {
      kind: 'show-deleted',
      by: 'president',
      when: at(-33, '12:40'),
      ...openMic,
    },
    { kind: 'ai-on', by: 'president', when: at(-33, '20:00') },
    {
      kind: 'show-created',
      by: 'president',
      when: at(-24, '21:50'),
      ...acoustic,
    },
    {
      kind: 'member-removed',
      by: 'president',
      when: at(-12, '17:03'),
      subject: 'Trà My',
    },
    { kind: 'invite-off', by: 'president', when: at(-12, '17:03') },
    {
      kind: 'show-changed',
      by: 'coordinator',
      when: at(-8, '22:26'),
      ...yearEnd,
      changes: [
        {
          field: 'date',
          before: at(20, '19:30').toISOString(),
          after: show('Tình Ca Tình Ta').eventAt.toISOString(),
        },
      ],
    },
    { kind: 'invite-on', by: 'president', when: at(-7, '18:05') },
    { kind: 'ask-link-on', by: 'president', when: at(-3, '20:30') },
    { kind: 'ai-off', by: 'president', when: at(-1, '22:30') },
    {
      kind: 'members-added',
      by: 'president',
      when: new Date(now.getTime() - 3 * HOUR),
      count: 1,
    },
    {
      kind: 'invite-reset',
      by: 'president',
      when: new Date(now.getTime() - 2 * HOUR),
    },
  ];
  await prisma.clubEvent.createMany({
    data: entries.map(({ by, who, when, changes, ...entry }) => {
      const { userId, name } = accounts.get(by)!;
      const about = who ? accounts.get(who) : undefined;
      return {
        ...entry,
        ...(about && { subject: about.name, subjectId: about.userId }),
        workspaceId,
        actorId: userId,
        actorName: name,
        createdAt: when,
        ...(changes && { changes }),
      };
    }),
  });
}
