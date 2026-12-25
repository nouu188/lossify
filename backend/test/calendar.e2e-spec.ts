import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { createTestApp } from './helpers/test-app';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { http, loginAs } from './helpers/http';
import type { PrismaService } from '../src/database/prisma.service';
import type { Member, Space, Workspace } from '../src/generated/prisma/client';
import type { CalendarLinkDto } from '../src/contracts/api';
import { DAY, HOUR, gearKey, songDedupeKey } from '../src/contracts/logic';

/*
 * The calendar feed: a private address per member, and only that member's own dates in it.
 * Dev-login is throttled to 10/min per IP: each person signs in once in beforeAll.
 */

const ORIGIN = 'http://localhost:5173';
const EMAILS = {
  root: 'root.person@lossify.local',
  alice: 'alice.person@lossify.local',
  bob: 'bob.person@lossify.local',
} as const;
type Who = keyof typeof EMAILS;

const inDays = (days: number, hours = 0) =>
  new Date(Date.now() + days * DAY + hours * HOUR);
const utc = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
/** Undoes folding and escaping, so assertions read like the calendar app does. */
const readable = (ics: string) =>
  ics
    .replace(/\r\n /g, '')
    .replace(/\\n/g, '\n')
    .replace(/\\([\\;,])/g, '$1');

describe('calendar (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let club: Workspace;
  let show: Space;
  const members = {} as Record<Who, Member>;
  const cookies = {} as Record<Who, string>;

  const as = (who: Who) => http(app, cookies[who]);
  const linkPath = () => `/api/workspaces/${club.id}/calendar-link`;
  /** Calendar apps send no cookie. */
  const fetchFeed = (url: string) => http(app).get(url.slice(ORIGIN.length));

  async function newLink(who: Who): Promise<string> {
    const res = await as(who).post(linkPath());
    expect(res.status).toBe(201);
    return (res.body as CalendarLinkDto).url!;
  }

  async function addSong(
    spaceId: string,
    title: string,
    parts: [name: string, memberIds: string[]][],
    more: {
      tone?: string;
      toneChange?: string;
      tempo?: number;
      meter?: string;
    } = {},
  ): Promise<string> {
    const song = await prisma.spaceSong.create({
      data: {
        spaceId,
        title,
        dedupeKey: songDedupeKey(title, ''),
        parts: parts.map(([name, memberIds]) => ({
          id: randomUUID(),
          name,
          memberIds,
        })),
        ...more,
      },
    });
    return song.id;
  }

  const addRehearsal = (
    spaceId: string,
    startsAt: Date,
    over: {
      location?: string;
      note?: string;
      fullCast?: boolean;
      songIds?: string[];
    } = {},
  ) =>
    prisma.rehearsal.create({
      data: {
        spaceId,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 2 * HOUR),
        location: over.location ?? 'Phòng CLB',
        note: over.note ?? '',
        fullCast: over.fullCast ?? false,
        songIds: over.songIds ?? [],
      },
    });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    await app.listen(0);
    await resetDb(prisma);
    club = await createClub(prisma, 'CLB Âm nhạc');
    for (const who of Object.keys(EMAILS) as Who[]) {
      const { member } = await addPerson(prisma, club.id, {
        email: EMAILS[who],
        name: `${who} Person`,
        role: who === 'root' ? 'admin' : 'member',
      });
      members[who] = member;
      cookies[who] = await loginAs(app, EMAILS[who]);
    }
    // The feed in Vietnamese is in language.e2e-spec.ts.
    await prisma.user.updateMany({ data: { language: 'en' } });
    show = await createShow(prisma, club.id, {
      name: 'Đêm nhạc mùa đông',
      eventAt: inDays(20),
      admins: [members.root.id],
      members: [members.alice.id, members.bob.id],
    });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('link', () => {
    it('needs a sign-in, and is a 404 for people outside the club', async () => {
      expect((await http(app).get(linkPath())).status).toBe(401);
      const other = await createClub(prisma, 'Another club');
      const path = `/api/workspaces/${other.id}/calendar-link`;
      expect((await as('alice').get(path)).status).toBe(404);
      expect((await as('alice').post(path)).status).toBe(404);
      expect((await as('alice').delete(path)).status).toBe(404);
    });

    it('goes from none to created, replaced and removed; old addresses stop at once', async () => {
      const none = await as('alice').get(linkPath());
      expect(none.status).toBe(200);
      expect(none.body).toEqual({ url: null });

      const first = await newLink('alice');
      expect(first).toMatch(
        /^http:\/\/localhost:5173\/api\/calendar\/[\w-]{43}\.ics$/,
      );
      expect((await as('alice').get(linkPath())).body).toEqual({ url: first });
      expect((await fetchFeed(first)).status).toBe(200);

      const second = await newLink('alice');
      expect(second).not.toBe(first);
      expect((await fetchFeed(first)).status).toBe(404);
      expect((await fetchFeed(second)).status).toBe(200);

      const removed = await as('alice').delete(linkPath());
      expect(removed.status).toBe(204);
      expect((await fetchFeed(second)).status).toBe(404);
      expect((await as('alice').get(linkPath())).body).toEqual({ url: null });
    });

    it('belongs to one person: a new address for one leaves the other alone', async () => {
      const bob = await newLink('bob');
      await newLink('alice');
      expect((await as('bob').get(linkPath())).body).toEqual({ url: bob });
      expect((await fetchFeed(bob)).status).toBe(200);
    });
  });

  describe('feed', () => {
    it('is a private, unindexed calendar file', async () => {
      const res = await fetchFeed(await newLink('alice'));
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toBe('text/calendar; charset=utf-8');
      expect(res.headers['cache-control']).toBe('private, max-age=300');
      expect(res.headers['x-robots-tag']).toBe('noindex');
      expect(res.headers['etag']).toBeTruthy();
      expect(readable(res.text)).toContain(
        'X-WR-CALNAME:Lossify: CLB Âm nhạc\r\n',
      );
    });

    it("has the member's own rehearsals and shows, and nobody else's", async () => {
      const { alice, bob } = members;
      const duet = await addSong(
        show.id,
        'Tình Cờ',
        [
          ['Vocals', [alice.id]],
          ['Guitar', [bob.id, alice.id]],
        ],
        { tone: 'Am', toneChange: 'Bm', tempo: 92, meter: '6/8' },
      );
      const bobOnly = await addSong(show.id, 'Bob Solo', [['Bass', [bob.id]]]);
      await prisma.space.update({
        where: { id: show.id },
        data: {
          venue: 'Hội trường A',
          lineup: [{ id: randomUUID(), name: 'Set', songIds: [duet, bobOnly] }],
        },
      });
      await prisma.availabilitySlot.create({
        data: {
          memberId: bob.id,
          startsAt: inDays(4, 1),
          endsAt: inDays(4, 9),
        },
      });
      const free = await prisma.availabilitySlot.findFirstOrThrow({
        where: { memberId: bob.id },
      });

      const called = await addRehearsal(show.id, inDays(3), {
        songIds: [bobOnly, duet],
        note: 'Mang dây đàn; đúng giờ, nhé',
      });
      const recent = await addRehearsal(show.id, inDays(-29), {
        songIds: [duet],
      });
      const wholeCast = await addRehearsal(show.id, inDays(5), {
        fullCast: true,
      });
      const notCalled = await addRehearsal(show.id, inDays(6), {
        songIds: [bobOnly],
      });
      const tooOld = await addRehearsal(show.id, inDays(-31), {
        songIds: [duet],
      });

      // A show of this club without Alice, and one of another club she is in.
      const bobsShow = await createShow(prisma, club.id, {
        name: 'Only Bob',
        members: [bob.id],
      });
      await addRehearsal(bobsShow.id, inDays(3), { fullCast: true });
      const otherClub = await createClub(prisma, 'Other club');
      const aliceThere = await prisma.member.create({
        data: {
          workspaceId: otherClub.id,
          userId: alice.userId,
          email: EMAILS.alice,
          capabilities: [],
          joinedAt: new Date(),
        },
      });
      const otherShow = await createShow(prisma, otherClub.id, {
        name: 'Other club show',
        members: [aliceThere.id],
      });
      await addRehearsal(otherShow.id, inDays(3), { fullCast: true });
      // A show long over keeps out, too.
      const oldShow = await createShow(prisma, club.id, {
        name: 'Long ago',
        eventAt: inDays(-40),
        members: [alice.id],
      });

      const res = await fetchFeed(await newLink('alice'));
      const ics = readable(res.text);
      const uids = [...ics.matchAll(/^UID:(.+)@lossify\r$/gm)].map((m) => m[1]);
      expect(uids).toEqual([recent.id, called.id, wholeCast.id, show.id]);
      for (const hidden of [notCalled, tooOld, bobsShow, otherShow, oldShow]) {
        expect(ics).not.toContain(hidden.id);
      }

      expect(ics).toContain('SUMMARY:Rehearsal: Đêm nhạc mùa đông\r\n');
      expect(ics).toContain('LOCATION:Phòng CLB\r\n');
      expect(ics).toContain(`DTSTART:${utc(called.startsAt)}\r\n`);
      expect(ics).toContain(`DTEND:${utc(called.endsAt)}\r\n`);
      expect(ics).toContain(
        [
          'DESCRIPTION:Your songs:',
          '- Tình Cờ: Vocals, Guitar (key Am → Bm, 92 BPM, 6/8)',
          '',
          'Mang dây đàn; đúng giờ, nhé',
          '',
          `${ORIGIN}/app/shows/${show.id}/rehearsals\r\n`,
        ].join('\n'),
      );

      expect(ics).toContain('SUMMARY:Show: Đêm nhạc mùa đông\r\n');
      expect(ics).toContain('LOCATION:Hội trường A\r\n');
      expect(ics).toContain(
        `DTEND:${utc(new Date(show.eventAt.getTime() + 3 * HOUR))}\r\n`,
      );
      expect(ics).toContain('The end time is estimated.');

      // Nothing about anyone else.
      expect(ics).not.toContain('Bob Solo');
      expect(ics).not.toMatch(/person/i);
      expect(ics).not.toContain('@lossify.local');
      expect(ics).not.toContain(utc(free.startsAt));
      expect(ics).not.toContain(utc(free.endsAt));
    });

    it('describes a whole-cast rehearsal by its run order, else by the lineup', async () => {
      const { alice, bob } = members;
      const cast = await createShow(prisma, club.id, {
        name: 'Whole cast',
        members: [alice.id, bob.id],
      });
      const hers = await addSong(cast.id, 'Hers', [['Vocals', [alice.id]]]);
      const his = await addSong(cast.id, 'His', [['Bass', [bob.id]]]);
      await addSong(cast.id, 'Only an idea', [['Vocals', [alice.id]]]);
      await prisma.space.update({
        where: { id: cast.id },
        data: {
          lineup: [{ id: randomUUID(), name: 'Set', songIds: [hers, his] }],
        },
      });
      const lineup = await addRehearsal(cast.id, inDays(1), { fullCast: true });
      const picked = await addRehearsal(cast.id, inDays(2), {
        fullCast: true,
        songIds: [his],
      });

      const ics = readable((await fetchFeed(await newLink('alice'))).text);
      const page = `${ORIGIN}/app/shows/${cast.id}/rehearsals`;
      const description = (id: string) =>
        ics.split(`UID:${id}@lossify`)[1].match(/DESCRIPTION:([^\r]*)/)?.[1];
      expect(description(lineup.id)).toBe(
        `Your songs:\n- Hers: Vocals\n\n${page}`,
      );
      expect(description(picked.id)).toBe(page);
      expect(ics).not.toContain('Only an idea');
    });

    it('says when to bring what, while the member is down to bring it', async () => {
      const { alice, bob } = members;
      const gig = await createShow(prisma, club.id, {
        name: 'With gear',
        eventAt: inDays(10),
        admins: [members.root.id],
        members: [alice.id, bob.id],
      });
      const thing = (name: string, note: string, people: Member[]) =>
        prisma.gearItem.create({
          data: {
            spaceId: gig.id,
            name,
            key: gearKey(name),
            note,
            isAdded: true,
            bringers: { create: people.map(({ id }) => ({ memberId: id })) },
          },
        });
      await thing('Keyboard', 'kèm chân đàn; pedal', [bob, alice]);
      await thing('Micro', '', [alice]);
      await thing('Loa', 'note for Bob', [bob]);
      const url = await newLink('alice');
      const entry = async () => {
        const ics = readable((await fetchFeed(url)).text);
        expect(ics).toContain(`UID:${gig.id}@lossify`);
        return ics
          .split('BEGIN:VEVENT')
          .find((event) => event.includes(`UID:${gig.id}-gear@lossify`));
      };
      // Home tells them. Here it needs a time.
      expect(await entry()).toBeUndefined();

      const gear = `/api/spaces/${gig.id}/gear`;
      const bringBy = inDays(10, -4);
      const { eventAt } = gig;
      await as('root')
        .patch(gear, { bringBy, seen: { bringBy: null, eventAt } })
        .expect(200);
      const first = await entry();
      expect(first).toContain('SUMMARY:Bring Keyboard, Micro to the show\r\n');
      expect(first).toContain(`DTSTART:${utc(bringBy)}\r\n`);
      expect(first).toContain(
        `DTEND:${utc(new Date(bringBy.getTime() + HOUR / 4))}\r\n`,
      );
      expect(first).toContain(
        `DESCRIPTION:- Keyboard: kèm chân đàn; pedal\n\n${ORIGIN}/app/shows/${gig.id}/lineup/gear\r\n`,
      );
      expect(first).not.toMatch(/Loa|note for Bob|LOCATION/);

      // Calendar apps take a change only with a later mark.
      const markOf = (event?: string) =>
        event?.match(/LAST-MODIFIED:(\w+)/)?.[1];
      await prisma.space.update({
        where: { id: gig.id },
        data: { updatedAt: inDays(-1), venue: 'Hội trường B' },
      });
      const before = await entry();
      expect(before).toContain(
        'SUMMARY:Bring Keyboard, Micro to Hội trường B\r\n',
      );
      const say = (thing: string, answer: string) =>
        as('alice').put(`${gear}/me`, { thing, answer, eventAt }).expect(200);
      await say('Keyboard', 'no');
      const after = await entry();
      expect(after).toContain('SUMMARY:Bring Micro to Hội trường B\r\n');
      expect(after).not.toContain('Keyboard');
      expect(markOf(after)! > markOf(before)!).toBe(true);
      await say('Micro', 'no');
      expect(await entry()).toBeUndefined();

      // The time belongs to the day of the show, and a "no" as well.
      await say('Micro', 'yes');
      expect(await entry()).toBeDefined();
      await prisma.space.update({
        where: { id: gig.id },
        data: { eventAt: inDays(12) },
      });
      expect(await entry()).toBeUndefined();
      await prisma.space.delete({ where: { id: gig.id } });
    });

    it('drops a show as soon as the member leaves it', async () => {
      const left = await createShow(prisma, club.id, {
        name: 'Left show',
        members: [members.alice.id],
      });
      await addRehearsal(left.id, inDays(3), { fullCast: true });
      const url = await newLink('alice');
      expect((await fetchFeed(url)).text).toContain('Left show');
      const removed = await as('root').delete(
        `/api/spaces/${left.id}/members/${members.alice.id}`,
      );
      expect(removed.status).toBe(200);
      const after = await fetchFeed(url);
      expect(after.status).toBe(200);
      expect(after.text).not.toContain('Left show');
    });

    it('answers 304 until something changes, then sends the new version', async () => {
      const url = await newLink('bob');
      const first = await fetchFeed(url);
      const etag = first.headers['etag'];
      const again = await fetchFeed(url).set('If-None-Match', etag);
      expect(again.status).toBe(304);
      expect(again.text).toBe('');

      const rehearsal = await prisma.rehearsal.findFirstOrThrow({
        where: { spaceId: show.id, fullCast: true },
      });
      const edit = await as('root').put(
        `/api/spaces/${show.id}/rehearsals/${rehearsal.id}`,
        {
          startsAt: rehearsal.startsAt.toISOString(),
          endsAt: rehearsal.endsAt.toISOString(),
          location: 'Studio Mới',
          note: '',
          fullCast: true,
          songIds: [],
          version: rehearsal.version,
        },
      );
      expect(edit.status).toBe(200);
      const changed = await fetchFeed(url).set('If-None-Match', etag);
      expect(changed.status).toBe(200);
      expect(changed.headers['etag']).not.toBe(etag);
      expect(readable(changed.text)).toContain(
        `UID:${rehearsal.id}@lossify\r\nSEQUENCE:${rehearsal.version + 1}\r\n`,
      );
      expect(readable(changed.text)).toContain('LOCATION:Studio Mới\r\n');
    });

    it('gives the same 404 for unknown and malformed addresses and removed members', async () => {
      const url = await newLink('bob');
      const removed = await as('root').delete(
        `/api/workspaces/${club.id}/members/${members.bob.id}`,
      );
      expect(removed.status).toBe(204);

      const addresses = [
        url,
        `${ORIGIN}/api/calendar/${'A'.repeat(43)}.ics`,
        `${ORIGIN}/api/calendar/nope.ics`,
        `${ORIGIN}/api/calendar/null.ics`,
        `${ORIGIN}/api/calendar/%00.ics`,
      ];
      for (const address of addresses) {
        const res = await fetchFeed(address);
        expect(res.status).toBe(404);
        expect(res.body).toMatchObject({
          code: 'not-found',
          detail:
            "This isn't available any more, or you don't have access to it.",
        });
        expect(res.headers['cache-control']).toBe('no-store');
      }
    });

    // Last on purpose: it uses up this address's allowance for the minute.
    it('is rate limited', async () => {
      const path = `${ORIGIN}/api/calendar/nope.ics`;
      const statuses: number[] = [];
      for (let i = 0; i < 61; i++)
        statuses.push((await fetchFeed(path)).status);
      expect(statuses.at(-1)).toBe(429);
    });
  });
});
