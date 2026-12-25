import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { AI_CONSENT_VERSION } from '../src/contracts/ai';
import { nothingAbout } from '../src/common/gear-store';
import { NOTHING_LEFT_OUT } from '../src/common/json-columns';
import { UndoMemory } from '../src/common/undo-memory';
import type { TimeAndPlace } from '../src/common/undo-memory';
import type { SongPart } from '../src/contracts/api';
import { DEFAULT_TIMEZONE } from '../src/contracts/constants';
import {
  addDaysYmd,
  todayYmd,
  zonedParts,
  zonedToInstant,
} from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import { SortLooks } from '../src/modules/pictures/sort-looks';
import type {
  PictureAlbum,
  Rehearsal,
  RehearsalReply,
  SpaceSong,
} from '../src/generated/prisma/client';
import { PictureStore } from '../src/modules/backstage/picture-store';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import { startFakeAnthropic } from './helpers/fake-anthropic';
import { TEST_ORIGIN, loginAs } from './helpers/http';
import { A_PICTURE, aBackstagePicture } from './helpers/pictures';
import { createTestApp } from './helpers/test-app';

/*
 * Who may do what, for every route of the API. A route without a row here makes this file fail.
 * Each request is sent once as every kind of person. A refused request must also leave the database as it was, and
 * an answer must not hold what that person may not see.
 */

const HOUR = 3_600_000;
const inHours = (hours: number) =>
  new Date(Date.now() + hours * HOUR).toISOString();
/** A time at which two hours end on the same day, whatever the time is now. */
const evening = (days: number) => {
  const day = addDaysYmd(todayYmd(DEFAULT_TIMEZONE), days);
  return zonedToInstant(day, '18:00', DEFAULT_TIMEZONE).toISOString();
};
/** When the target has time. */
const FREE_AT = inHours(24);
/** The end of the id of the pictures that the target looks through. */
const THEIR_PORTION = 'feedfacefeed';

const WHO = [
  'nobody', // not signed in
  'otherAdmin', // runs another club
  'notInShow', // in the club, but not in this show
  'inShow',
  'showAdmin',
  'clubAdmin', // in no show
  'pastAdmin', // admin of a show that is over, and asks for the things of that one
] as const;
type Who = (typeof WHO)[number];
type Statuses = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

const everyone = (ok: number): Statuses => [ok, ok, ok, ok, ok, ok, ok];
const signedIn = (ok: number): Statuses => [401, ok, ok, ok, ok, ok, ok];
const club = (ok: number): Statuses => [401, 404, ok, ok, ok, ok, ok];
const clubAdmin = (ok: number): Statuses => [401, 404, 403, 403, 403, ok, 403];
/** People outside a show do not even learn that it exists. */
const show = (ok: number): Statuses => [401, 404, 404, ok, ok, ok, ok];
/** Also after the show. */
const showAdmin = (ok: number): Statuses => [401, 404, 404, 403, ok, ok, ok];
/** Only until the show is over; club admins always. */
const planner = (ok: number): Statuses => [401, 404, 404, 403, ok, ok, 403];
/** A show in which the whole club sorts pictures: whoever only helps there gets nothing else of it. */
const helper = (ok: number): Statuses => [401, 404, 404, 404, 404, ok, 404];
/** The free time of the target: club admins, and admins of a show they are in until it is over. */
const freeTimeOf = (ok: number): Statuses => [401, 404, 403, 403, ok, ok, 403];

/** Ids for the `:params` of a route. They belong to somebody else ("target") unless a rule says otherwise. */
interface Ids {
  workspaceId: string;
  spaceId: string;
  memberId: string;
  songId: string;
  sectionId: string;
  rehearsalId: string;
  /** A rehearsal without a time yet, and the first time that is possible. */
  pollId: string;
  timeId: string;
  proposalId: string;
  code: string;
  token: string;
  invitationId: string;
  requestId: string;
  /** Pictures one by one. */
  albumId: string;
  /** Pictures that the target looks through at the moment, while people sort them. */
  portionId: string;
  /** A backstage picture. */
  pictureId: string;
  size: string;
}
/** A show with the things the requests are about. */
interface Built {
  ids: Ids;
  idea: string;
  firstSection: string;
  chat: { conversationId: string; messageId: string };
  /** What the target said, and about which time and place. */
  answered: RehearsalReply;
  plannedFor: TimeAndPlace;
  /** Looks like the idea, and is not in the show any more. */
  deleted: SpaceSong;
  /** Everybody in the show. All of them are down to bring the cajon. */
  cast: string[];
  eventAt: Date;
  /** A time that the third of the cast suggested and nobody else has answered, and one for the rehearsal that is set. */
  suggested: string;
  otherTime: string;
  /** A rehearsal whose time was chosen together a moment ago. */
  justSet: Rehearsal;
  /** An album that is a folder, and the picture in the other one. */
  folder: PictureAlbum;
  picture: string;
  /** A backstage picture that the target deleted. */
  takenAway: string;
}
type Json = Record<string, unknown>;
interface Rule {
  expect: Statuses;
  name?: string;
  query?: string;
  body?: Json | ((who: Who) => Json | FormData | Promise<Json>);
  ids?: (who: Who) => Partial<Ids>;
  /** What of PRIVATE this route tells everybody. */
  tells?: string[];
}

describe('Access (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let origin: string;
  let fake: Awaited<ReturnType<typeof startFakeAnthropic>>;
  let first: Built;
  let over: Built;
  /** The show that somebody asks about. */
  const at = (who: Who) => (who === 'pastAdmin' ? over : first);
  /** Things of another show of the same club, and of another club. */
  let elsewhere: Record<'show' | 'club', Ids>;
  const elsewherePicture = {
    show: 'drive-of-the-second-show',
    club: 'drive-of-the-third-show',
  };
  /** In both of these shows, with parts that somebody else filled in. */
  let helped: string;
  const cookies: Partial<Record<Who, string>> = {};
  const own: Partial<Record<Who, string>> = {};
  /** Another club waits for the answer of each of them. */
  const invitations: Partial<Record<Who, string>> = {};
  /** Each of them asks to join yet another club. */
  const requests: Partial<Record<Who, string>> = {};
  /** A backstage picture that each of them has just deleted. */
  const deletedBy: Partial<Record<Who, string>> = {};

  const range = () => `from=${inHours(0)}&to=${inHours(24 * 7)}`;
  const song = (more: Json = {}) => ({
    version: 1,
    title: 'New title',
    artist: '',
    recordingUrl: null,
    durationSec: null,
    recordingTone: null,
    chartUrl: null,
    tone: null,
    toneChange: null,
    notes: '',
    parts: [],
    ...more,
  });
  const details = (eventAt: string) => ({
    version: 1,
    name: 'Renamed',
    eventAt,
    venue: '',
    description: '',
  });
  const rehearsal = (more: Json = {}) => ({
    startsAt: inHours(72),
    endsAt: inHours(74),
    location: 'Hall',
    fullCast: true,
    songIds: [],
    ...more,
  });
  const freeTime = () => ({
    add: [{ startsAt: inHours(100), endsAt: inHours(102) }],
    remove: [{ startsAt: FREE_AT, endsAt: inHours(26) }],
  });
  /** Undos as they are after a change by a show admin; the ids are made here because only that person gets them. */
  const undoRemoval = (who: Who) => {
    const { workspaceId, spaceId, memberId } = at(who).ids;
    return app
      .get(UndoMemory)
      .keep('removed-person', { workspaceId, spaceId, memberId }, memberId, {
        role: 'member',
        createdAt: new Date(),
        places: [],
        stretches: [],
        takes: [],
        replies: [],
        removedAt: new Date(),
        gear: [],
        pollAnswers: [],
      });
  };
  const undoReply = (who: Who) => {
    const { ids, answered, plannedFor } = at(who);
    const { workspaceId, spaceId, memberId, rehearsalId } = ids;
    return app
      .get(UndoMemory)
      .keep(
        'replaced-reply',
        { workspaceId, spaceId, memberId, rehearsalId },
        memberId,
        {
          before: answered,
          writtenAt: answered.updatedAt,
          rehearsal: plannedFor,
        },
      );
  };
  /** Set, and ahead in every show, also in the one that is over. Nobody has answered it. */
  const theOneAhead = (who: Who) => ({ rehearsalId: at(who).justSet.id });
  const undoReplyAhead = (who: Who) => {
    const { ids, justSet } = at(who);
    const { workspaceId, spaceId, memberId } = ids;
    return app
      .get(UndoMemory)
      .keep(
        'replaced-reply',
        { workspaceId, spaceId, memberId, rehearsalId: justSet.id },
        memberId,
        { before: null, writtenAt: null, rehearsal: justSet },
      );
  };
  const undoDeletion = (who: Who) => {
    const { ids, deleted } = at(who);
    const { workspaceId, spaceId, memberId } = ids;
    return app
      .get(UndoMemory)
      .keep(
        'deleted-song',
        { workspaceId, spaceId, songId: deleted.id },
        memberId,
        { song: deleted, takes: [], inShow: new Map() },
      );
  };
  /** Of the person in the address. */
  const undoPuttingBack = (memberId: string) => {
    const { workspaceId } = first.ids;
    return app
      .get(UndoMemory)
      .keep('put-back-free-time', { workspaceId, memberId }, memberId, {
        writers: [],
        added: [{ start: Date.now() + 30 * HOUR, end: Date.now() + 31 * HOUR }],
        removed: [],
      });
  };
  const undoSetTime = (
    who: Who,
    { by = self(who).memberId, asAdmin = false } = {},
  ) => {
    const { ids, justSet } = at(who);
    const { workspaceId, spaceId } = ids;
    const { id, startsAt, version } = justSet;
    const timeId = randomUUID();
    const time = { id: timeId, pollId: id, startsAt, suggestedById: null };
    return app
      .get(UndoMemory)
      .keep(
        'set-time',
        { workspaceId, spaceId, memberId: by, rehearsalId: id },
        by,
        {
          poll: {
            ...{ id, spaceId, rehearsalId: null, state: 'open', note: '' },
            ...{ minutes: 120, location: 'Hall', fullCast: true, songIds: [] },
            ...{ answerBy: '', version, updatedAt: new Date() },
            minutesBefore: null,
            times: [{ ...time, answers: [] }],
          },
          before: null,
          timeId,
          after: { version, replies: [] },
          asAdmin,
        },
      );
  };
  /** As the page shows it: the one part of a song. */
  const theirPart = async (songId: string) => {
    const song = await prisma.spaceSong.findUniqueOrThrow({
      where: { id: songId },
    });
    const [{ id, memberIds }] = song.parts as unknown as SongPart[];
    return { parts: [{ songId, partId: id, memberIds }] };
  };
  /** Of the person who asks: nobody else can use it. */
  const undoParts = (
    who: Who,
    { workspaceId, spaceId }: Pick<Ids, 'workspaceId' | 'spaceId'> = at(who)
      .ids,
  ) => {
    const by = self(who).memberId;
    const part = { id: randomUUID(), name: 'Drums', memberIds: [] };
    return app
      .get(UndoMemory)
      .keep('removed-parts', { workspaceId, spaceId, memberId: by }, by, {
        songs: [
          { songId: at(who).ids.songId, had: [], parts: [{ part, at: 0 }] },
        ],
        inShow: new Map(),
      });
  };
  /** Of the person who asks: nobody else can use it. */
  const undoPictures = (
    who: Who,
    { workspaceId, spaceId }: Pick<Ids, 'workspaceId' | 'spaceId'> = at(who)
      .ids,
  ) => {
    const { folder } = at(who);
    const by = self(who).memberId;
    const files = [{ driveId: 'taken-off-the-show', resourceKey: null }];
    const before = { ...folder, id: randomUUID(), folderId: null, files };
    return app
      .get(UndoMemory)
      .keep('pictures', { workspaceId, spaceId, memberId: by }, by, {
        did: 'pictures-removed',
        albums: [{ id: before.id, before, after: null }],
      });
  };
  /** Of the person who asks, like that of pictures. */
  const undoGear = (
    who: Who,
    { workspaceId, spaceId }: Pick<Ids, 'workspaceId' | 'spaceId'> = at(who)
      .ids,
  ) => {
    const by = self(who).memberId;
    const now = new Date();
    const before = {
      ...nothingAbout('Taken off the list'),
      ...{ id: randomUUID(), spaceId: at(who).ids.spaceId, version: 1 },
      ...{ isAdded: true, createdAt: now, updatedAt: now, bringers: [] },
    };
    return app
      .get(UndoMemory)
      .keep('gear', { workspaceId, spaceId, memberId: by }, by, {
        rows: [{ key: before.key, before, after: null }],
      });
  };
  /** As a page shows it before somebody changes it. */
  const cajon = (who: Who) => ({
    thing: 'Cajon',
    seen: {
      memberIds: at(who).cast,
      ...{ atVenue: false, venue: '', eventAt: at(who).eventAt },
    },
  });
  const canBring = (who: Who) => ({
    thing: 'Cajon',
    answer: 'yes',
    eventAt: at(who).eventAt,
  });
  const theFolder = (who: Who) => ({ albumId: at(who).folder.id });
  const newPicture = () => ({ pictureId: randomUUID() });
  /** Nobody of them is in that show. The whole club can sort its pictures, and only its admin sees anything else of it. */
  const whereTheyHelp = {
    name: 'where they only help with sorting',
    ids: () => elsewhere.show,
  };
  const pictureDeletedByThem = (who: Who) => ({
    pictureId: deletedBy[who] ?? first.ids.pictureId,
  });
  const ownInvitation = (who: Who) => ({
    invitationId: invitations[who] ?? first.ids.invitationId,
  });
  const ownRequest = (who: Who) => ({
    requestId: requests[who] ?? first.ids.requestId,
  });
  const askCode = () => ({ code: 'ask-link-of-the-club' });
  const self = (who: Who) => ({ memberId: own[who] ?? first.ids.memberId });
  const theIdea = (who: Who) => ({ songId: at(who).idea });
  /** The poll about another time for the rehearsal that is set. */
  const thePollOfTheRehearsal = (who: Who) => ({
    pollId: at(who).ids.rehearsalId,
    timeId: at(who).otherTime,
  });
  const timeOf = (who: Who) => ({ timeId: at(who).ids.timeId, version: 1 });
  const poll = (more: Json = {}) => ({
    minutes: 120,
    location: 'Hall',
    fullCast: true,
    songIds: [],
    ...more,
  });

  const answerTo = (answer: string) => ({
    ids: [first.ids.requestId],
    answer,
  });

  const CLUB = '/api/workspaces/:workspaceId';
  const SHOW = '/api/spaces/:spaceId';
  const RULES: Record<string, Rule | Rule[]> = {
    'GET /api/health': { expect: everyone(200) },
    'GET /api/auth/config': { expect: everyone(200) },
    'POST /api/auth/google': {
      body: { credential: 'not-a-google-credential' },
      expect: everyone(401),
    },
    'POST /api/auth/dev-login': {
      body: { email: 'target@access.test', code: 'wrong-code' },
      expect: everyone(401),
    },
    'POST /api/auth/logout': { expect: everyone(204) },
    'POST /api/auth/logout-everywhere': { expect: signedIn(204) },
    'GET /api/me': { expect: signedIn(200) },
    'PATCH /api/me': { body: { language: 'vi' }, expect: signedIn(204) },
    'POST /api/me/invitations/:invitationId/accept': [
      { name: 'own', expect: signedIn(200), ids: ownInvitation },
      { name: 'of somebody else', expect: signedIn(404) },
    ],
    'DELETE /api/me/invitations/:invitationId': [
      { name: 'own', expect: signedIn(204), ids: ownInvitation },
      { name: 'of somebody else', expect: signedIn(404) },
    ],
    // The same for a request of somebody else, one that is answered and one that never was: nobody learns which.
    'DELETE /api/me/join-requests/:requestId': [
      { name: 'own', expect: signedIn(204), ids: ownRequest },
      { name: 'of somebody else', expect: signedIn(204) },
    ],
    'GET /api/events': {
      query: 'workspaceId=:workspaceId',
      expect: club(200),
    },
    'GET /api/events/last': {
      query: 'workspaceId=:workspaceId',
      expect: club(200),
    },

    // Everybody here is in a club already. Who is in none: club-admin.e2e-spec.ts.
    'POST /api/workspaces': {
      body: { name: 'New club', timezone: 'Asia/Ho_Chi_Minh' },
      expect: signedIn(409),
    },
    [`GET ${CLUB}`]: { expect: club(200) },
    [`PATCH ${CLUB}`]: [
      { body: { name: 'Renamed' }, expect: clubAdmin(200) },
      { body: { aiEnabled: false }, expect: clubAdmin(200) },
      { body: { showAdminsInvite: true }, expect: clubAdmin(200) },
      { body: { membersAddPictures: false }, expect: clubAdmin(200) },
    ],
    // Not even its admin deletes a club with people in it.
    [`DELETE ${CLUB}`]: { expect: clubAdmin(409) },
    [`GET ${CLUB}/history`]: { expect: clubAdmin(200) },
    [`GET ${CLUB}/parts/names`]: {
      query: 'language=vi',
      expect: clubAdmin(200),
    },
    [`POST ${CLUB}/parts/names`]: {
      body: { language: 'vi' },
      expect: clubAdmin(200),
    },
    [`POST ${CLUB}/invite-link`]: { expect: clubAdmin(201) },
    [`DELETE ${CLUB}/invite-link`]: { expect: clubAdmin(204) },
    // Whoever runs a show can add people to it.
    [`GET ${CLUB}/members`]: { expect: [401, 404, 403, 403, 200, 200, 403] },
    // With showAdminsInvite also whoever runs a show: coordinator.e2e-spec.ts.
    [`POST ${CLUB}/members`]: {
      body: { emails: ['new@access.test'] },
      expect: clubAdmin(201),
    },
    [`PATCH ${CLUB}/members/:memberId`]: [
      { body: { role: 'admin' }, expect: clubAdmin(200) },
      { body: { capabilities: ['Bass'] }, expect: clubAdmin(200) },
      {
        name: 'own role',
        body: { role: 'admin' },
        ids: self,
        expect: [401, 404, 403, 403, 403, 403, 403],
      },
      {
        name: 'own parts',
        body: { capabilities: ['Bass'] },
        ids: self,
        expect: club(200),
      },
    ],
    [`DELETE ${CLUB}/members/:memberId`]: { expect: clubAdmin(204) },
    [`POST ${CLUB}/invitations/take-back`]: {
      body: () => ({ memberIds: [first.ids.memberId] }),
      expect: clubAdmin(200),
    },
    'GET /api/join/:code': [
      { expect: everyone(200) },
      {
        name: 'of the link for asking to join',
        ids: askCode,
        expect: everyone(200),
      },
    ],
    'POST /api/join/:code': [
      { expect: [401, 201, 200, 200, 200, 200, 200] },
      {
        name: 'of the link for asking to join',
        ids: askCode,
        expect: [401, 404, 200, 200, 200, 200, 200],
      },
    ],
    'POST /api/join/:code/request': [
      { ids: askCode, expect: signedIn(200) },
      { name: 'of the invite link', expect: signedIn(404) },
    ],
    [`POST ${CLUB}/ask-link`]: { expect: clubAdmin(200) },
    [`POST ${CLUB}/ask-link/renew`]: { expect: clubAdmin(200) },
    [`DELETE ${CLUB}/ask-link`]: { expect: clubAdmin(204) },
    [`GET ${CLUB}/join-requests`]: { expect: clubAdmin(200) },
    [`POST ${CLUB}/join-requests/answer`]: [
      { name: 'yes', body: () => answerTo('accept'), expect: clubAdmin(200) },
      { name: 'no', body: () => answerTo('decline'), expect: clubAdmin(200) },
    ],

    [`GET ${CLUB}/spaces`]: { expect: club(200) },
    [`POST ${CLUB}/spaces`]: {
      body: () => ({ name: 'New show', eventAt: inHours(500) }),
      expect: clubAdmin(201),
    },
    [`GET ${SHOW}`]: { expect: show(200) },
    [`PATCH ${SHOW}`]: [
      { body: () => details(inHours(400)), expect: planner(200) },
      {
        name: 'to a date that is over',
        body: () => details(inHours(-400)),
        expect: showAdmin(200),
      },
    ],
    [`DELETE ${SHOW}`]: { expect: [401, 404, 404, 403, 403, 204, 403] },
    [`GET ${SHOW}/members`]: { expect: show(200) },
    [`POST ${SHOW}/members`]: {
      body: () => ({ memberIds: [own.notInShow] }),
      expect: showAdmin(201),
    },
    [`POST ${SHOW}/members/take-back`]: {
      body: () => ({ memberIds: [first.ids.memberId] }),
      expect: showAdmin(200),
    },
    [`GET ${SHOW}/members/:memberId/impact`]: { expect: showAdmin(200) },
    [`PATCH ${SHOW}/members/:memberId`]: [
      { body: { role: 'admin' }, expect: showAdmin(200) },
      {
        name: 'parts that somebody chose themselves',
        body: { capabilities: ['Bass'] },
        expect: [401, 404, 404, 403, 403, 200, 403],
      },
      {
        name: 'parts that somebody else filled in',
        body: { capabilities: ['Bass'] },
        ids: () => ({ memberId: helped }),
        expect: showAdmin(200),
      },
    ],
    [`DELETE ${SHOW}/members/:memberId`]: { expect: showAdmin(200) },
    [`POST ${SHOW}/members/:memberId/restore`]: [
      { body: undoRemoval, expect: showAdmin(200) },
      {
        name: 'with an id that is not known',
        body: () => ({ undoId: randomUUID() }),
        expect: showAdmin(404),
      },
    ],

    [`GET ${SHOW}/songs`]: { expect: show(200) },
    [`POST ${SHOW}/songs`]: [
      { name: 'an idea', body: { title: 'Hello' }, expect: show(201) },
      {
        name: 'straight into the lineup',
        body: (who) => ({
          title: 'Hello',
          sectionId: at(who).firstSection,
        }),
        expect: showAdmin(201),
      },
    ],
    [`PUT ${SHOW}/songs/:songId`]: [
      { body: song(), expect: showAdmin(200) },
      {
        name: 'the idea of somebody else',
        body: song(),
        ids: theIdea,
        expect: showAdmin(200),
      },
    ],
    [`PATCH ${SHOW}/songs/:songId/me`]: {
      body: { liked: true },
      expect: show(200),
    },
    [`PUT ${SHOW}/songs/:songId/cues`]: {
      body: { cues: [] },
      expect: show(200),
    },
    [`DELETE ${SHOW}/songs/:songId`]: { expect: showAdmin(200) },
    // Only whoever deleted it gets the id, and that can be the person who suggested it.
    [`POST ${SHOW}/songs/:songId/restore`]: [
      {
        body: undoDeletion,
        ids: (who) => ({ songId: at(who).deleted.id }),
        expect: show(200),
      },
      {
        name: 'with an id that is not known',
        body: () => ({ undoId: randomUUID() }),
        expect: show(404),
      },
    ],
    [`POST ${SHOW}/songs/:songId/finalize`]: {
      body: (who) => ({ sectionId: at(who).firstSection }),
      ids: theIdea,
      expect: showAdmin(200),
    },
    [`POST ${SHOW}/songs/:songId/unfinalize`]: { expect: showAdmin(200) },
    [`POST ${SHOW}/lineup/move`]: {
      body: (who) => ({
        songId: at(who).ids.songId,
        sectionId: at(who).ids.sectionId,
        index: 0,
      }),
      expect: showAdmin(200),
    },
    [`POST ${SHOW}/parts/remove`]: {
      body: (who) => theirPart(at(who).ids.songId),
      expect: planner(200),
    },
    [`POST ${SHOW}/parts/restore`]: [
      { body: (who) => undoParts(who), expect: planner(200) },
      {
        name: 'with an id that is not known',
        body: () => ({ undoId: randomUUID() }),
        expect: planner(404),
      },
    ],
    [`POST ${SHOW}/sections`]: {
      body: { name: 'New' },
      expect: showAdmin(201),
    },
    [`PATCH ${SHOW}/sections/:sectionId`]: {
      body: { name: 'New' },
      expect: showAdmin(200),
    },
    [`POST ${SHOW}/sections/:sectionId/move`]: {
      body: { index: 0 },
      expect: showAdmin(200),
    },
    [`DELETE ${SHOW}/sections/:sectionId`]: { expect: showAdmin(200) },

    [`GET ${SHOW}/pictures`]: { expect: show(200) },
    [`POST ${SHOW}/pictures`]: {
      body: {
        links: ['https://drive.google.com/drive/folders/another-shared-folder'],
      },
      expect: showAdmin(201),
    },
    [`POST ${SHOW}/pictures/undo`]: [
      { body: (who) => undoPictures(who), expect: showAdmin(204) },
      {
        name: 'with an id that is not known',
        body: () => ({ undoId: randomUUID() }),
        expect: showAdmin(404),
      },
    ],
    [`POST ${SHOW}/pictures/hide`]: {
      body: (who) => ({ driveId: at(who).picture, isHidden: true }),
      expect: showAdmin(204),
    },

    [`GET ${SHOW}/pictures/sort`]: { query: 'look=visit', expect: show(200) },
    // There is one already. Starting one: picture-sort.e2e-spec.ts.
    [`POST ${SHOW}/pictures/sort`]: {
      body: (who) => ({ albumId: at(who).ids.albumId }),
      expect: showAdmin(409),
    },
    [`PATCH ${SHOW}/pictures/sort`]: {
      body: { forClub: true, isStopped: true },
      expect: showAdmin(200),
    },
    [`DELETE ${SHOW}/pictures/sort`]: { expect: showAdmin(204) },
    [`GET ${SHOW}/pictures/sort/pictures`]: [
      { expect: show(200) },
      { name: 'skipped', query: 'only=skipped', expect: showAdmin(200) },
    ],
    [`GET ${SHOW}/pictures/sort/names`]: [
      { expect: show(200) },
      { name: 'skipped', query: 'only=skipped', expect: showAdmin(200) },
    ],
    [`POST ${SHOW}/pictures/sort/decide`]: {
      body: (who) => ({ driveId: at(who).picture, answer: 'best' }),
      expect: showAdmin(204),
    },
    [`POST ${SHOW}/pictures/sort/next`]: [
      { expect: show(200) },
      {
        name: 'where the whole club is asked',
        ids: () => ({ spaceId: elsewhere.show.spaceId }),
        expect: club(200),
        // The name of the show, and nothing else of it.
        tells: ['another show'],
      },
    ],
    [`PUT ${SHOW}/pictures/sort/portions/:portionId`]: [
      {
        body: { answers: [{ at: 0, answer: 'choose' }] },
        expect: show(200),
      },
      {
        name: 'where the whole club is asked',
        body: { answers: [{ at: 0, answer: 'choose' }] },
        ids: () => elsewhere.show,
        expect: club(200),
      },
      {
        name: 'that is not in this show',
        body: { answers: [{ at: 0, answer: 'choose' }] },
        ids: () => ({ portionId: elsewhere.show.portionId }),
        expect: show(404),
      },
    ],

    [`PATCH ${SHOW}/pictures/:albumId`]: {
      body: { name: 'Poster' },
      expect: showAdmin(200),
    },
    [`DELETE ${SHOW}/pictures/:albumId`]: { expect: showAdmin(200) },
    [`POST ${SHOW}/pictures/:albumId/remove`]: {
      body: (who) => ({ driveId: at(who).picture }),
      expect: showAdmin(200),
    },
    [`GET ${SHOW}/pictures/:albumId/files`]: [
      { ids: theFolder, expect: show(200) },
      { name: 'of an album that is no folder', expect: show(404) },
    ],

    [`GET ${SHOW}/gear`]: { expect: show(200) },
    [`POST ${SHOW}/gear`]: {
      body: { name: 'Guitar amp' },
      expect: showAdmin(201),
    },
    [`PATCH ${SHOW}/gear`]: {
      body: (who) => ({
        bringBy: null,
        seen: { bringBy: null, eventAt: at(who).eventAt },
      }),
      expect: showAdmin(200),
    },
    [`PATCH ${SHOW}/gear/thing`]: {
      body: (who) => ({ ...cajon(who), note: 'with the bag' }),
      expect: showAdmin(200),
    },
    [`PUT ${SHOW}/gear/people`]: {
      body: (who) => ({
        choices: [{ ...cajon(who), memberIds: [at(who).ids.memberId] }],
      }),
      expect: showAdmin(200),
    },
    [`PUT ${SHOW}/gear/me`]: {
      body: canBring,
      // Nobody brings something to a show they are not in, or to one that is over.
      expect: [401, 404, 404, 200, 200, 403, 403],
    },
    [`PUT ${SHOW}/gear/answers/:memberId`]: {
      body: canBring,
      expect: showAdmin(200),
    },
    [`POST ${SHOW}/gear/undo`]: [
      { body: (who) => undoGear(who), expect: showAdmin(200) },
      {
        name: 'with an id that is not known',
        body: () => ({ undoId: randomUUID() }),
        expect: showAdmin(404),
      },
    ],

    [`GET ${SHOW}/backstage`]: [
      { expect: show(200) },
      { ...whereTheyHelp, expect: helper(200) },
    ],
    // With membersAddPictures off only its admins.
    [`PUT ${SHOW}/backstage/:pictureId`]: [
      {
        body: () => aBackstagePicture(),
        ids: newPicture,
        expect: show(200),
      },
      {
        name: 'under the id of a picture of somebody else',
        body: () => aBackstagePicture(),
        expect: [401, 404, 404, 404, 404, 404, 404],
      },
      {
        ...whereTheyHelp,
        body: () => aBackstagePicture(),
        ids: () => ({ ...elsewhere.show, ...newPicture() }),
        expect: helper(200),
      },
    ],
    [`GET ${SHOW}/backstage/:pictureId/:size`]: [
      { expect: show(200) },
      { ...whereTheyHelp, expect: helper(200) },
    ],
    [`GET ${SHOW}/backstage/zip`]: [
      { expect: showAdmin(200) },
      { ...whereTheyHelp, expect: helper(200) },
    ],
    [`POST ${SHOW}/backstage/:pictureId/keep`]: [
      { body: { isKept: true }, expect: showAdmin(204) },
      { ...whereTheyHelp, body: { isKept: true }, expect: helper(204) },
    ],
    // Whoever is in a picture asks nobody.
    [`DELETE ${SHOW}/backstage/:pictureId`]: [
      { expect: show(204) },
      { ...whereTheyHelp, expect: helper(204) },
    ],
    [`POST ${SHOW}/backstage/:pictureId/restore`]: [
      { ids: pictureDeletedByThem, expect: show(204) },
      {
        name: 'one that somebody else deleted',
        ids: (who) => ({ pictureId: at(who).takenAway }),
        expect: show(404),
      },
      { ...whereTheyHelp, expect: helper(404) },
    ],

    [`GET ${SHOW}/rehearsals`]: { expect: show(200) },
    [`POST ${SHOW}/rehearsals`]: {
      body: () => rehearsal(),
      expect: showAdmin(201),
    },
    [`PUT ${SHOW}/rehearsals/:rehearsalId`]: {
      body: () => rehearsal({ version: 1 }),
      expect: showAdmin(200),
    },
    [`PUT ${SHOW}/rehearsals/:rehearsalId/me`]: {
      body: { reply: 'yes' },
      // A club admin who is not in the show has nothing to answer, and nobody answers a rehearsal that is over.
      expect: [401, 404, 404, 200, 200, 403, 403],
    },
    [`DELETE ${SHOW}/rehearsals/:rehearsalId/me/note`]: { expect: show(200) },
    // Nor is one written down for somebody else after that, or after the show: its rehearsal can still be ahead.
    [`PUT ${SHOW}/rehearsals/:rehearsalId/replies/:memberId`]: [
      { body: { reply: 'yes' }, expect: planner(200) },
      {
        name: 'of one that is ahead',
        body: { reply: 'yes' },
        ids: theOneAhead,
        expect: planner(200),
      },
    ],
    [`POST ${SHOW}/rehearsals/:rehearsalId/replies/:memberId/restore`]: [
      { body: undoReply, expect: planner(200) },
      {
        name: 'of one that is ahead',
        body: undoReplyAhead,
        ids: theOneAhead,
        expect: planner(200),
      },
      {
        name: 'with an id that is not known',
        body: () => ({ undoId: randomUUID() }),
        expect: planner(404),
      },
    ],
    [`DELETE ${SHOW}/rehearsals/:rehearsalId`]: { expect: showAdmin(204) },

    [`GET ${SHOW}/rehearsal-polls`]: { expect: show(200) },
    [`POST ${SHOW}/rehearsal-polls`]: {
      body: () => poll({ times: [evening(3), evening(4)] }),
      expect: showAdmin(201),
    },
    [`PUT ${SHOW}/rehearsal-polls/:pollId`]: [
      { body: poll({ version: 1 }), expect: showAdmin(200) },
      {
        name: 'of a rehearsal that is set',
        body: poll({ version: 1 }),
        ids: thePollOfTheRehearsal,
        expect: showAdmin(409),
      },
    ],
    [`DELETE ${SHOW}/rehearsal-polls/:pollId`]: [
      { expect: showAdmin(204) },
      {
        name: 'of a rehearsal that is set',
        ids: thePollOfTheRehearsal,
        expect: showAdmin(409),
      },
    ],
    [`PUT ${SHOW}/rehearsal-polls/:pollId/answers/:memberId`]: [
      {
        name: 'own',
        body: (who) => ({
          answers: [{ timeId: at(who).ids.timeId, reply: 'late' }],
        }),
        ids: self,
        // A club admin who is not in the show is not needed.
        expect: [401, 404, 404, 200, 200, 403, 200],
      },
      {
        name: 'of somebody who has not answered',
        body: (who) => ({
          answers: [{ timeId: at(who).suggested, reply: 'late' }],
        }),
        expect: planner(200),
      },
    ],
    [`POST ${SHOW}/rehearsal-polls/:pollId/times`]: {
      body: () => ({ startsAt: evening(5) }),
      expect: show(200),
    },
    [`DELETE ${SHOW}/rehearsal-polls/:pollId/times/:timeId`]: [
      { expect: showAdmin(204) },
      {
        name: 'the own one, or as an admin that of a member',
        ids: (who) => ({ timeId: at(who).suggested }),
        expect: show(204),
      },
    ],
    [`POST ${SHOW}/rehearsal-polls/:pollId/set`]: [
      { name: 'when nobody is missing', body: timeOf, expect: show(200) },
      {
        name: 'when people are missing',
        body: (who) => ({ ...timeOf(who), timeId: at(who).suggested }),
        expect: showAdmin(200),
      },
    ],
    // Only of a rehearsal that is set, and only until it begins.
    [`POST ${SHOW}/rehearsal-polls/:pollId/keep`]: {
      ids: thePollOfTheRehearsal,
      expect: [401, 404, 404, 403, 204, 204, 409],
    },
    [`PUT ${SHOW}/rehearsals/:rehearsalId/poll`]: {
      body: () => ({ addTimes: [evening(5)], version: 1 }),
      expect: [401, 404, 404, 403, 200, 200, 409],
    },
    // Nobody here has said that they come late or cannot come.
    [`POST ${SHOW}/rehearsals/:rehearsalId/times`]: {
      body: () => ({ startsAt: evening(5) }),
      expect: [401, 404, 404, 403, 403, 403, 409],
    },
    // Only for whoever set the time. That can be somebody who does not run the show.
    [`POST ${SHOW}/rehearsals/:rehearsalId/unset`]: [
      {
        name: 'what the person set',
        body: (who) => undoSetTime(who),
        ids: theOneAhead,
        expect: show(200),
      },
      {
        name: 'what the person set when they ran the show',
        body: (who) => undoSetTime(who, { asAdmin: true }),
        ids: theOneAhead,
        expect: showAdmin(200),
      },
      {
        name: 'what somebody else set',
        body: (who) => undoSetTime(who, { by: at(who).ids.memberId }),
        ids: theOneAhead,
        expect: show(404),
      },
    ],
    [`GET ${CLUB}/members/:memberId/availability`]: [
      { query: 'range', expect: freeTimeOf(200) },
      { name: 'own', query: 'range', ids: self, expect: club(200) },
      {
        // Only whoever may see everybody in the club learns that nobody has it.
        name: 'of an id that is not known',
        query: 'range',
        ids: () => ({ memberId: randomUUID() }),
        expect: [401, 404, 403, 403, 403, 404, 403],
      },
    ],
    [`POST ${CLUB}/members/:memberId/availability/changes`]: [
      { body: freeTime, expect: freeTimeOf(204) },
      { name: 'own', body: freeTime, ids: self, expect: club(204) },
    ],
    [`POST ${CLUB}/members/:memberId/availability/put-back`]: [
      { expect: freeTimeOf(200) },
      { name: 'own', ids: self, expect: club(200) },
    ],
    [`POST ${CLUB}/members/:memberId/availability/restore`]: [
      {
        body: (who) => undoPuttingBack(at(who).ids.memberId),
        expect: freeTimeOf(204),
      },
      {
        name: 'own',
        body: (who) => undoPuttingBack(self(who).memberId),
        ids: self,
        expect: club(204),
      },
      {
        name: 'with an id that is not known',
        body: () => ({ undoId: randomUUID() }),
        expect: freeTimeOf(404),
      },
      {
        name: 'with the id for somebody else',
        body: () => undoPuttingBack(randomUUID()),
        ids: self,
        expect: club(404),
      },
    ],
    // Always the caller's own.
    [`POST ${CLUB}/availability/agree`]: {
      body: () => ({ at: inHours(0) }),
      expect: club(204),
    },
    [`GET ${SHOW}/availability`]: { query: 'range', expect: planner(200) },
    [`GET ${CLUB}/home`]: { expect: club(200) },
    // Whoever runs a show gets the numbers of that show.
    [`GET ${CLUB}/overview`]: { expect: [401, 404, 403, 403, 200, 200, 200] },
    [`GET ${CLUB}/stats`]: { expect: [401, 404, 403, 403, 200, 200, 200] },
    [`GET ${CLUB}/calendar-link`]: { expect: club(200) },
    [`POST ${CLUB}/calendar-link`]: { expect: club(201) },
    [`DELETE ${CLUB}/calendar-link`]: { expect: club(204) },
    // Calendar apps cannot sign in: the address itself is the secret.
    'GET /api/calendar/:token.ics': {
      expect: everyone(200),
      tells: ['the show', 'a show that is over'],
    },

    [`GET ${CLUB}/songs/search`]: {
      query: 'q=lineup&scope=club',
      expect: club(200),
    },
    [`GET ${CLUB}/songs/lookup`]: {
      name: 'an address that is not looked up',
      query: 'url=https://example.invalid/x',
      expect: club(422),
    },

    [`GET ${CLUB}/ai`]: { expect: club(200) },
    [`PUT ${CLUB}/ai/me`]: { body: { excluded: true }, expect: club(200) },
    [`POST ${CLUB}/ai/runs`]: {
      body: (who) => ({ message: 'Hi', spaceId: at(who).ids.spaceId }),
      expect: show(200),
    },
    [`GET ${CLUB}/ai/conversation`]: { expect: club(200) },
    [`GET ${CLUB}/ai/history`]: { expect: club(200) },
    [`DELETE ${CLUB}/ai/history`]: { expect: club(204) },
    [`POST ${CLUB}/ai/proposals/:proposalId/apply`]: {
      name: 'a suggestion made to somebody else',
      expect: club(404),
    },
    [`POST ${CLUB}/ai/proposals/:proposalId/discard`]: {
      name: 'a suggestion made to somebody else',
      expect: club(404),
    },
    [`POST ${CLUB}/ai/reports`]: {
      name: 'an answer given to somebody else',
      body: (who) => ({
        ...at(who).chat,
        reason: 'wrong',
        includeText: true,
      }),
      expect: club(404),
    },
    [`GET ${CLUB}/ai/reports`]: { expect: clubAdmin(200) },
  };

  /** What an answer may hold only for some people. The words are in the rows that beforeAll() writes. */
  const PRIVATE: Record<string, { text: RegExp; visibleTo: Who[] }> = {
    'the email of somebody else': {
      text: /target@access\.test/,
      visibleTo: ['clubAdmin'],
    },
    'the invite link': { text: /invite-of-the-club/, visibleTo: ['clubAdmin'] },
    'the link for asking to join': {
      text: /ask-link-of-the-club/,
      visibleTo: ['clubAdmin'],
    },
    'who asks to join': { text: /asker/i, visibleTo: ['clubAdmin'] },
    'a private calendar address': {
      text: /calendar-of-the-target/,
      visibleTo: [],
    },
    'why somebody does not come': {
      text: /reason-of-the-target/,
      visibleTo: ['showAdmin', 'clubAdmin', 'pastAdmin'],
    },
    'who wrote down whether somebody can bring something': {
      text: /gearHelper/i,
      visibleTo: ['showAdmin', 'clubAdmin', 'pastAdmin'],
    },
    'who wrote down which times suit somebody': {
      text: /pollHelper/i,
      visibleTo: ['showAdmin', 'clubAdmin', 'pastAdmin'],
    },
    'when somebody has time': {
      text: new RegExp(FREE_AT),
      visibleTo: ['showAdmin', 'clubAdmin'],
    },
    'who helped somebody with their free time': {
      text: /timeHelper/i,
      visibleTo: ['showAdmin', 'clubAdmin'],
    },
    'who filled in the parts of somebody': {
      text: /partsHelper/i,
      visibleTo: ['showAdmin', 'clubAdmin', 'pastAdmin'],
    },
    'the chat of somebody else': { text: /chat-of-the-target/, visibleTo: [] },
    'a report about an answer': {
      text: /report-of-the-target/,
      visibleTo: ['clubAdmin'],
    },
    'the history of the club': {
      text: /history-of-the-club/,
      visibleTo: ['clubAdmin'],
    },
    'an invitation to somebody else': {
      text: /club-that-wants-the-target/,
      visibleTo: [],
    },
    'who looks at which pictures': {
      text: new RegExp(`takenBy|${THEIR_PORTION}`, 'i'),
      visibleTo: [],
    },
    'the show': {
      text: /(First|the first) show/,
      visibleTo: ['inShow', 'showAdmin', 'clubAdmin'],
    },
    'a show that is over': {
      text: /(Old|the old) show/,
      visibleTo: ['clubAdmin', 'pastAdmin'],
    },
    'another show': {
      text: /(Second|the second) show/,
      visibleTo: ['clubAdmin'],
    },
    'another club': {
      text: /Other club|Third show/,
      visibleTo: ['otherAdmin'],
    },
  };

  beforeAll(async () => {
    fake = await startFakeAnthropic(() => ({ text: 'ok' }));
    process.env.ANTHROPIC_API_KEY = 'test-key';
    process.env.AI_BASE_URL = fake.url;
    ({ app, prisma } = await createTestApp());
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;
    origin = `http://127.0.0.1:${port}`;

    await resetDb(prisma);
    await buildClubs();
    for (const who of WHO)
      if (who !== 'nobody')
        cookies[who] = await loginAs(app, `${who.toLowerCase()}@access.test`);
    // Else the first visit to the pictures that people sort does it, and writes in the background.
    for (const { spaceId, workspaceId } of [
      first.ids,
      over.ids,
      elsewhere.show,
    ])
      await app.get(SortLooks).look({ id: spaceId, workspaceId }).running;
    await rememberRows();
  });

  afterAll(async () => {
    for (const table of TABLES)
      await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS "_kept_${table}"`);
    await app.close();
    await fake.close();
  });

  it('has a rule for every route', () => {
    const { stack } = (
      app.getHttpAdapter().getInstance() as {
        router: { stack: { route?: { path: string; methods: object } }[] };
      }
    ).router;
    const routes = stack.flatMap(({ route }) =>
      route
        ? Object.keys(route.methods).map(
            (method) => `${method.toUpperCase()} ${route.path}`,
          )
        : [],
    );
    expect(routes.length).toBeGreaterThan(50);
    expect(Object.keys(RULES).sort()).toEqual(routes.sort());
  });

  describe.each(
    Object.entries(RULES).flatMap(([route, rules]) =>
      [rules].flat().map((rule) => ({
        route,
        rule,
        title: rule.name ? `${route}: ${rule.name}` : route,
      })),
    ),
  )('$title', ({ route, rule }) => {
    it.each(WHO.map((who, i) => ({ who, status: rule.expect[i] })))(
      'answers $status to $who',
      async ({ who, status }) => {
        const [method, pattern] = route.split(' ');
        const body =
          typeof rule.body === 'function' ? await rule.body(who) : rule.body;
        const target = { ...at(who).ids, ...rule.ids?.(who) };
        const query = rule.query === 'range' ? range() : rule.query;
        const path = fill(query ? `${pattern}?${query}` : pattern, target);

        const before = await contents();
        const answer = await send(who, method, path, body);
        const after = await contents();
        await restore(before, after);

        expect(answer.status).toBe(status);
        if (status >= 400 || method === 'GET') expect(after).toEqual(before);
        // An error names the address that was asked for.
        const shown = answer.text.replaceAll(path, '');
        const leaked = Object.entries(PRIVATE)
          .filter(
            ([name, { text, visibleTo }]) =>
              !visibleTo.includes(who) &&
              !rule.tells?.includes(name) &&
              text.test(shown),
          )
          .map(([name]) => name);
        expect(leaked).toEqual([]);
      },
    );
  });

  describe('things of one show or club, asked for through another', () => {
    const ELSEWHERE: {
      name: string;
      from: 'show' | 'club';
      request: (
        there: Ids,
        who: Who,
      ) => [string, string, (object | Promise<object>)?];
    }[] = (['show', 'club'] as const).flatMap((from) => [
      {
        name: 'change a song',
        from,
        request: (t) => ['PUT', `${SHOW}/songs/${t.songId}`, song()],
      },
      {
        name: 'like a song',
        from,
        request: (t) => [
          'PATCH',
          `${SHOW}/songs/${t.songId}/me`,
          { liked: true },
        ],
      },
      {
        name: 'write cues',
        from,
        request: (t) => ['PUT', `${SHOW}/songs/${t.songId}/cues`, { cues: [] }],
      },
      {
        name: 'delete a song',
        from,
        request: (t) => ['DELETE', `${SHOW}/songs/${t.songId}`],
      },
      {
        name: 'remove a part from a song there',
        from,
        request: (t) => ['POST', `${SHOW}/parts/remove`, theirPart(t.songId)],
      },
      {
        name: 'bring back parts there with an undo from here',
        from,
        request: (t, who) => [
          'POST',
          `/api/spaces/${t.spaceId}/parts/restore`,
          undoParts(who),
        ],
      },
      {
        name: 'bring back parts here with an undo from there',
        from,
        request: ({ workspaceId, spaceId }, who) => [
          'POST',
          `${SHOW}/parts/restore`,
          undoParts(who, { workspaceId, spaceId }),
        ],
      },
      {
        name: 'move a song into this lineup',
        from,
        request: (t, who) => [
          'POST',
          `${SHOW}/lineup/move`,
          { songId: t.songId, sectionId: at(who).firstSection, index: 0 },
        ],
      },
      {
        name: 'put a song into a section there',
        from,
        request: (t, who) => [
          'POST',
          `${SHOW}/songs/${at(who).idea}/finalize`,
          { sectionId: t.sectionId },
        ],
      },
      {
        name: 'add a song to a section there',
        from,
        request: (t) => [
          'POST',
          `${SHOW}/songs`,
          { title: 'Hello', sectionId: t.sectionId },
        ],
      },
      {
        name: 'give a part to a person there',
        from,
        request: (t) => [
          'PUT',
          `${SHOW}/songs/:songId`,
          song({ parts: [{ name: 'Vocals', memberIds: [t.memberId] }] }),
        ],
      },
      {
        name: 'make a person there an admin',
        from,
        request: (t) => [
          'PATCH',
          `${SHOW}/members/${t.memberId}`,
          { role: 'admin' },
        ],
      },
      {
        name: 'change a rehearsal',
        from,
        request: (t) => [
          'PUT',
          `${SHOW}/rehearsals/${t.rehearsalId}`,
          rehearsal({ version: 1 }),
        ],
      },
      {
        name: 'answer a rehearsal',
        from,
        request: (t) => [
          'PUT',
          `${SHOW}/rehearsals/${t.rehearsalId}/me`,
          { reply: 'yes' },
        ],
      },
      {
        name: 'write down an answer to a rehearsal there',
        from,
        request: (t) => [
          'PUT',
          `${SHOW}/rehearsals/${t.rehearsalId}/replies/${t.memberId}`,
          { reply: 'yes' },
        ],
      },
      {
        name: 'write down an answer of a person there',
        from,
        request: (t) => [
          'PUT',
          `${SHOW}/rehearsals/:rehearsalId/replies/${t.memberId}`,
          { reply: 'yes' },
        ],
      },
      {
        name: 'answer a time there',
        from,
        request: (t, who) => [
          'PUT',
          `${SHOW}/rehearsal-polls/${t.pollId}/answers/${self(who).memberId}`,
          { answers: [{ timeId: t.timeId, reply: 'yes' }] },
        ],
      },
      {
        name: 'answer a time there in a poll from here',
        from,
        request: (t, who) => [
          'PUT',
          `${SHOW}/rehearsal-polls/:pollId/answers/${self(who).memberId}`,
          { answers: [{ timeId: t.timeId, reply: 'yes' }] },
        ],
      },
      {
        name: 'write down which times suit a person there',
        from,
        request: (t, who) => [
          'PUT',
          `${SHOW}/rehearsal-polls/:pollId/answers/${t.memberId}`,
          { answers: [{ timeId: at(who).ids.timeId, reply: 'yes' }] },
        ],
      },
      {
        name: 'change a poll there',
        from,
        request: (t) => [
          'PUT',
          `${SHOW}/rehearsal-polls/${t.pollId}`,
          poll({ version: 1 }),
        ],
      },
      {
        name: 'cancel a poll there',
        from,
        request: (t) => ['DELETE', `${SHOW}/rehearsal-polls/${t.pollId}`],
      },
      {
        name: 'suggest a time there',
        from,
        request: (t) => [
          'POST',
          `${SHOW}/rehearsal-polls/${t.pollId}/times`,
          { startsAt: evening(5) },
        ],
      },
      {
        name: 'take off a time there',
        from,
        request: (t) => [
          'DELETE',
          `${SHOW}/rehearsal-polls/:pollId/times/${t.timeId}`,
        ],
      },
      {
        name: 'set a time there',
        from,
        request: (t) => [
          'POST',
          `${SHOW}/rehearsal-polls/${t.pollId}/set`,
          { timeId: t.timeId, version: 1 },
        ],
      },
      {
        name: 'set a time there in a poll from here',
        from,
        request: (t) => [
          'POST',
          `${SHOW}/rehearsal-polls/:pollId/set`,
          { timeId: t.timeId, version: 1 },
        ],
      },
      {
        name: 'keep the time of a rehearsal there',
        from,
        request: (t) => [
          'POST',
          `${SHOW}/rehearsal-polls/${t.rehearsalId}/keep`,
        ],
      },
      {
        name: 'choose the time of a rehearsal there again',
        from,
        request: (t) => [
          'PUT',
          `${SHOW}/rehearsals/${t.rehearsalId}/poll`,
          { addTimes: [evening(5)], version: 1 },
        ],
      },
      {
        name: 'undo that somebody set a time there',
        from,
        request: (t, who) => [
          'POST',
          `${SHOW}/rehearsals/${t.rehearsalId}/unset`,
          undoSetTime(who),
        ],
      },
      {
        name: 'suggest another time for a rehearsal there',
        from,
        request: (t) => [
          'POST',
          `${SHOW}/rehearsals/${t.rehearsalId}/times`,
          { startsAt: evening(5) },
        ],
      },
      {
        name: 'choose the parts of a person there',
        from,
        request: (t) => [
          'PATCH',
          `${SHOW}/members/${t.memberId}`,
          { capabilities: ['Bass'] },
        ],
      },
      {
        name: 'bring back a person there with an undo from here',
        from,
        request: (t, who) => [
          'POST',
          `${SHOW}/members/${t.memberId}/restore`,
          undoRemoval(who),
        ],
      },
      {
        name: 'bring back a song there with an undo from here',
        from,
        request: (t, who) => [
          'POST',
          `/api/spaces/${t.spaceId}/songs/${at(who).deleted.id}/restore`,
          undoDeletion(who),
        ],
      },
      {
        name: 'add pictures to an album there',
        from,
        request: (t) => [
          'POST',
          `${SHOW}/pictures`,
          {
            links: ['https://drive.google.com/file/d/one-more-picture/view'],
            albumId: t.albumId,
          },
        ],
      },
      {
        name: 'name an album there',
        from,
        request: (t) => [
          'PATCH',
          `${SHOW}/pictures/${t.albumId}`,
          { name: 'Poster' },
        ],
      },
      {
        name: 'remove an album there',
        from,
        request: (t) => ['DELETE', `${SHOW}/pictures/${t.albumId}`],
      },
      {
        name: 'look into an album there',
        from,
        request: (t) => ['GET', `${SHOW}/pictures/${t.albumId}/files`],
      },
      {
        name: 'sort the pictures of an album there',
        from,
        request: (t) => [
          'PATCH',
          `${SHOW}/pictures/sort`,
          { addAlbumId: t.albumId },
        ],
      },
      {
        name: 'start sorting an album there',
        from,
        request: (t) => [
          'POST',
          `${SHOW}/pictures/sort`,
          { albumId: t.albumId },
        ],
      },
      {
        name: 'choose a picture there',
        from,
        request: () => [
          'POST',
          `${SHOW}/pictures/sort/decide`,
          { driveId: elsewherePicture[from], answer: 'best' },
        ],
      },
      {
        name: 'say something about the pictures that somebody has there',
        from,
        request: (t) => [
          'PUT',
          `${SHOW}/pictures/sort/portions/${t.portionId}`,
          { answers: [{ at: 0, answer: 'choose' }] },
        ],
      },
      {
        name: 'bring back pictures there with an undo from here',
        from,
        request: (t, who) => [
          'POST',
          `/api/spaces/${t.spaceId}/pictures/undo`,
          undoPictures(who),
        ],
      },
      {
        name: 'bring back pictures here with an undo from there',
        from,
        request: ({ workspaceId, spaceId }, who) => [
          'POST',
          `${SHOW}/pictures/undo`,
          undoPictures(who, { workspaceId, spaceId }),
        ],
      },
      {
        name: 'let a person there bring something',
        from,
        request: (t, who) => [
          'PUT',
          `${SHOW}/gear/people`,
          { choices: [{ ...cajon(who), memberIds: [t.memberId] }] },
        ],
      },
      {
        name: 'write down whether a person there can bring something',
        from,
        request: (t, who) => [
          'PUT',
          `${SHOW}/gear/answers/${t.memberId}`,
          canBring(who),
        ],
      },
      {
        name: 'bring back a list there with an undo from here',
        from,
        request: (t, who) => [
          'POST',
          `/api/spaces/${t.spaceId}/gear/undo`,
          undoGear(who),
        ],
      },
      {
        name: 'bring back a list here with an undo from there',
        from,
        request: ({ workspaceId, spaceId }, who) => [
          'POST',
          `${SHOW}/gear/undo`,
          undoGear(who, { workspaceId, spaceId }),
        ],
      },
      {
        name: 'open a backstage picture there',
        from,
        request: (t) => ['GET', `${SHOW}/backstage/${t.pictureId}/picture`],
      },
      {
        name: 'send a backstage picture under the id of one there',
        from,
        request: (t) => [
          'PUT',
          `${SHOW}/backstage/${t.pictureId}`,
          aBackstagePicture(),
        ],
      },
      {
        name: 'keep a backstage picture there',
        from,
        request: (t) => [
          'POST',
          `${SHOW}/backstage/${t.pictureId}/keep`,
          { isKept: true },
        ],
      },
      {
        name: 'delete a backstage picture there',
        from,
        request: (t) => ['DELETE', `${SHOW}/backstage/${t.pictureId}`],
      },
      {
        name: 'bring back through that show a backstage picture deleted here',
        from,
        request: (t, who) => [
          'POST',
          `/api/spaces/${t.spaceId}/backstage/${pictureDeletedByThem(who).pictureId}/restore`,
        ],
      },
      {
        name: 'rehearse a song from there',
        from,
        request: (t) => [
          'POST',
          `${SHOW}/rehearsals`,
          rehearsal({ fullCast: false, songIds: [t.songId] }),
        ],
      },
    ]);
    ELSEWHERE.push(
      {
        name: 'add a person of that club to the show',
        from: 'club',
        request: (t) => [
          'POST',
          `${SHOW}/members`,
          { memberIds: [t.memberId] },
        ],
      },
      {
        name: 'make a person of that club an admin',
        from: 'club',
        request: (t) => [
          'PATCH',
          `${CLUB}/members/${t.memberId}`,
          { role: 'admin' },
        ],
      },
      {
        name: 'remove a person of that club',
        from: 'club',
        request: (t) => ['DELETE', `${CLUB}/members/${t.memberId}`],
      },
      {
        name: 'mark free time for a person of that club',
        from: 'club',
        request: (t) => [
          'POST',
          `${CLUB}/members/${t.memberId}/availability/changes`,
          freeTime(),
        ],
      },
      {
        name: 'put back the free time of a person of that club',
        from: 'club',
        request: (t) => [
          'POST',
          `${CLUB}/members/${t.memberId}/availability/put-back`,
        ],
      },
      {
        name: 'ask the assistant about a show of that club',
        from: 'club',
        request: (t) => [
          'POST',
          `${CLUB}/ai/runs`,
          { message: 'Hi', spaceId: t.spaceId },
        ],
      },
    );

    it.each(ELSEWHERE)(
      '$name (another $from): refused for everybody',
      async ({ from, request }) => {
        for (const who of WHO) {
          const [method, pattern, body] = request(elsewhere[from], who);
          const path = fill(pattern, at(who).ids);
          const before = await contents();
          const { status } = await send(who, method, path, await body);
          const after = await contents();
          await restore(before, after);
          expect({ who, refused: status >= 400 && status < 500 }).toEqual({
            who,
            refused: true,
          });
          expect(after).toEqual(before);
        }
      },
    );
  });

  function fill(path: string, target: Ids): string {
    return path.replace(/:([a-zA-Z]+)/g, (whole, name: string) =>
      name in target ? target[name as keyof Ids] : whole,
    );
  }

  async function send(who: Who, method: string, path: string, body?: object) {
    const stop = new AbortController();
    const cookie = cookies[who];
    const res = await fetch(origin + path, {
      method,
      signal: stop.signal,
      headers: {
        Origin: TEST_ORIGIN,
        ...(cookie && { Cookie: cookie }),
        // A form names its own type, with the line between its parts.
        ...(body &&
          !(body instanceof FormData) && {
            'Content-Type': 'application/json',
          }),
      },
      body: body instanceof FormData ? body : body && JSON.stringify(body),
    });
    // The live updates never end.
    if (path.startsWith('/api/events?') && res.ok) {
      stop.abort();
      return { status: res.status, text: '' };
    }
    return { status: res.status, text: await res.text() };
  }

  /** Parents first, so that rows can be put back in this order. */
  const TABLES = [
    'User',
    'Session',
    'Workspace',
    'JoinRequest',
    'Member',
    'Space',
    'PictureAlbum',
    'HiddenPicture',
    'PictureSort',
    'PicturePortion',
    'BackstagePicture',
    'SpaceMember',
    'GearItem',
    'GearBringer',
    'SpaceSong',
    'SongTake',
    'AvailabilitySlot',
    'FreeTimeHelp',
    'Rehearsal',
    'RehearsalReply',
    'RehearsalPoll',
    'PollTime',
    'PollAnswer',
    'AiConsent',
    'AiConversation',
    'AiProposal',
    'AiRun',
    'ClubEvent',
  ];

  /** Every row of every table, as text. */
  async function contents(): Promise<Record<string, string[]>> {
    // A look at the pictures that people sort goes on behind the answer.
    for (const { spaceId } of [first.ids, over.ids, elsewhere.show])
      await app.get(SortLooks).of(spaceId)?.running;
    const all: Record<string, string[]> = {};
    for (const table of TABLES) {
      const rows = await prisma.$queryRawUnsafe<object[]>(
        `SELECT * FROM "${table}" ORDER BY rowid`,
      );
      all[table] = rows.map((row) => JSON.stringify(row)).sort();
    }
    return all;
  }

  /** Keeps a copy of all rows next to the tables. */
  async function rememberRows() {
    const tables = await prisma.$queryRaw<{ name: string }[]>`
      SELECT name FROM sqlite_master
      WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'`;
    expect(tables.map((t) => t.name).sort()).toEqual([...TABLES].sort());
    for (const table of TABLES) {
      await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS "_kept_${table}"`);
      await prisma.$executeRawUnsafe(
        `CREATE TABLE "_kept_${table}" AS SELECT * FROM "${table}"`,
      );
    }
  }

  async function restore(before: object, after: object) {
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    await prisma.$transaction([
      prisma.$executeRawUnsafe('DELETE FROM "Workspace"'),
      prisma.$executeRawUnsafe('DELETE FROM "User"'),
      ...TABLES.map((table) =>
        prisma.$executeRawUnsafe(
          `INSERT INTO "${table}" SELECT * FROM "_kept_${table}"`,
        ),
      ),
    ]);
  }

  async function buildClubs() {
    const here = await createClub(prisma, 'This club');
    const there = await createClub(prisma, 'Other club');
    await prisma.workspace.update({
      where: { id: here.id },
      data: {
        aiAllowed: true,
        aiEnabled: true,
        inviteCode: 'invite-of-the-club',
        inviteExpiresAt: new Date(Date.now() + 24 * HOUR),
        askCode: askCode().code,
        askOpen: true,
      },
    });
    const join = async (workspaceId: string, name: string, role?: 'admin') => {
      const email = `${name.toLowerCase()}@access.test`;
      const person = { email, name, role, capabilities: ['Vocals'] };
      const { member } = await addPerson(prisma, workspaceId, person);
      await prisma.aiConsent.create({
        data: { memberId: member.id, textVersion: AI_CONSENT_VERSION },
      });
      return member.id;
    };
    own.clubAdmin = await join(here.id, 'clubAdmin', 'admin');
    own.showAdmin = await join(here.id, 'showAdmin');
    own.inShow = await join(here.id, 'inShow');
    own.notInShow = await join(here.id, 'notInShow');
    own.pastAdmin = await join(here.id, 'pastAdmin');
    const target = await join(here.id, 'target');
    const elsewhereAdmin = await join(here.id, 'elsewhereAdmin');
    helped = await join(here.id, 'helped');
    await prisma.member.update({
      where: { id: helped },
      data: {
        partsById: await join(here.id, 'partsHelper'),
        partsByName: 'partsHelper',
      },
    });
    const timeHelper = await join(here.id, 'timeHelper');
    await prisma.freeTimeHelp.create({
      data: {
        memberId: target,
        writers: [{ memberId: timeHelper, name: 'timeHelper' }],
        before: [],
        at: new Date(),
      },
    });
    own.otherAdmin = await join(there.id, 'otherAdmin', 'admin');

    const invite = async (clubName: string, names: string[]) => {
      const { id: workspaceId } = await createClub(prisma, clubName);
      const rows = names.map((name) =>
        prisma.member.create({
          data: {
            workspaceId,
            email: `${name.toLowerCase()}@access.test`,
            capabilities: [],
          },
        }),
      );
      return (await prisma.$transaction(rows)).map((row) => row.id);
    };
    const guests = WHO.filter((who) => who !== 'nobody');
    for (const [i, id] of (await invite('Third club', [...guests])).entries())
      invitations[guests[i]] = id;
    const [invitationId] = await invite('club-that-wants-the-target', [
      'target',
    ]);

    const ask = async (workspaceId: string, userId: string) =>
      (
        await prisma.joinRequest.create({
          data: { workspaceId, userId, capabilities: [], note: 'I am asker' },
        })
      ).id;
    const { id: fourth } = await createClub(prisma, 'Fourth club');
    for (const who of guests) {
      const email = `${who.toLowerCase()}@access.test`;
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      requests[who] = await ask(fourth, user.id);
    }
    const asker = await prisma.user.create({
      data: { email: 'asker@access.test', name: 'Asker' },
    });
    const requestId = await ask(here.id, asker.id);

    const build = async (
      workspaceId: string,
      name: string,
      admin: string,
      members: string[],
      hoursAhead = 24 * 7,
      forClub = false,
    ): Promise<Built> => {
      const space = await createShow(prisma, workspaceId, {
        name,
        eventAt: new Date(inHours(hoursAhead)),
        admins: [admin],
        members,
      });
      const person = members[0] ?? admin;
      const add = (title: string) =>
        prisma.spaceSong.create({
          data: {
            spaceId: space.id,
            title,
            dedupeKey: title,
            proposedById: person,
            parts: [{ id: randomUUID(), name: 'Vocals', memberIds: [person] }],
          },
        });
      const inLineup = await add(`Song of the ${name.toLowerCase()}`);
      const notYet = await add(`Idea of the ${name.toLowerCase()}`);
      const sections = [
        { id: randomUUID(), name: 'First', songIds: [inLineup.id] },
        { id: randomUUID(), name: 'Empty', songIds: [] },
      ];
      await prisma.space.update({
        where: { id: space.id },
        data: { lineup: sections },
      });
      const planned = await prisma.rehearsal.create({
        data: {
          spaceId: space.id,
          startsAt: inHours(hoursAhead - 120),
          endsAt: inHours(hoursAhead - 118),
          location: 'Hall',
          fullCast: true,
          songIds: [],
          replies: {
            create: {
              memberId: person,
              reply: 'no',
              note: 'reason-of-the-target',
            },
          },
        },
        include: { replies: true },
      });
      const justSet = await prisma.rehearsal.create({
        data: {
          spaceId: space.id,
          startsAt: evening(4),
          endsAt: new Date(Date.parse(evening(4)) + 2 * HOUR),
          location: 'Hall',
          fullCast: true,
          songIds: [],
        },
      });
      const picture = `drive-of-the-${name.toLowerCase().replace(' ', '-')}`;
      const album = await prisma.pictureAlbum.create({
        data: {
          spaceId: space.id,
          files: [
            { driveId: picture, resourceKey: null },
            { driveId: `${picture}-2`, resourceKey: null },
          ],
        },
      });
      // People sort them: the target looks at the first one, and nobody at the other.
      const portionId = randomUUID().replace(/\w+$/, THEIR_PORTION);
      const one = (at: number, more: object) => ({
        albumId: album.id,
        position: at,
        pictures: [(album.files as object[])[at]] as object[],
        letters: '.',
        ...more,
      });
      await prisma.pictureSort.create({
        data: {
          spaceId: space.id,
          albumIds: [album.id],
          readIds: [album.id],
          forClub,
          leftOut: { ...NOTHING_LEFT_OUT },
          portions: {
            create: [
              one(0, {
                id: portionId,
                takenById: person,
                takenAt: new Date(),
              }),
              one(1, {}),
            ],
          },
        },
      });
      const folder = await prisma.pictureAlbum.create({
        data: { spaceId: space.id, folderId: `folder-${picture}`, files: [] },
      });
      const cast = [admin, ...members];
      const addPoll = async (
        columns: { id?: string; rehearsalId?: string; state: string },
        times: { suggestedById?: string; startsAt: string; yes: string[] }[],
      ) => {
        const facts = { minutes: 120, location: 'Hall', fullCast: true };
        const row = await prisma.rehearsalPoll.create({
          data: { spaceId: space.id, ...facts, songIds: [], ...columns },
        });
        const added: string[] = [];
        for (const { yes, ...time } of times) {
          const answers = yes.map((memberId) => ({
            memberId,
            reply: 'yes',
            ...(memberId === person && { setByName: 'pollHelper' }),
          }));
          const { id } = await prisma.pollTime.create({
            data: { pollId: row.id, ...time, answers: { create: answers } },
          });
          added.push(id);
        }
        return { id: row.id, times: added };
      };
      // The third of the cast, where there is one, has suggested the second time.
      const suggestedById = cast.at(2);
      const choosing = await addPoll({ state: 'open' }, [
        { startsAt: evening(2), yes: cast },
        {
          ...{ startsAt: evening(3), suggestedById },
          yes: suggestedById ? [suggestedById] : [],
        },
      ]);
      const again = { id: planned.id, rehearsalId: planned.id, state: 'asked' };
      const other = await addPoll(again, [
        { startsAt: evening(4), suggestedById: person, yes: [person] },
      ]);
      const answerFor = zonedParts(space.eventAt, DEFAULT_TIMEZONE).ymd;
      const said = { answer: 'yes', answerFor, setByName: 'gearHelper' };
      await prisma.gearItem.create({
        data: {
          spaceId: space.id,
          name: 'Cajon',
          key: 'cajon',
          isAdded: true,
          bringers: {
            create: cast.map((memberId) => ({
              memberId,
              ...(memberId === person && said),
            })),
          },
        },
      });
      const backstage = async (removedById?: string) => {
        const fileId = randomUUID();
        await app
          .get(PictureStore)
          .write(fileId, { picture: A_PICTURE, small: A_PICTURE });
        const { id } = await prisma.backstagePicture.create({
          data: {
            id: randomUUID(),
            fileId,
            spaceId: space.id,
            memberId: person,
            note: `Backstage of ${name.replace(/^./, (c) => `the ${c.toLowerCase()}`)}`,
            width: 36,
            height: 64,
            bytes: 2 * A_PICTURE.length,
            takenAt: new Date(),
            removedById,
            removedAt: removedById && new Date(),
          },
        });
        return id;
      };
      const pictureId = await backstage();
      const takenAway = await backstage(person);
      for (const who of WHO) {
        const by = own[who];
        const isHere = by && (who === 'pastAdmin') === hoursAhead < 0;
        if (isHere && workspaceId === here.id && !deletedBy[who])
          deletedBy[who] = await backstage(by);
      }
      await prisma.availabilitySlot.create({
        data: {
          memberId: person,
          startsAt: FREE_AT,
          endsAt: inHours(27),
        },
      });
      const conversation = await prisma.aiConversation.create({
        data: {
          memberId: person,
          model: 'test',
          promptVersion: 1,
          transcript: [],
          people: {},
          messages: ['user', 'assistant'].map((role) => ({
            id: randomUUID(),
            role,
            text: 'chat-of-the-target',
            tools: [],
            outcome: role === 'user' ? null : 'complete',
            createdAt: inHours(0),
          })),
        },
      });
      const { id: messageId } = (conversation.messages as { id: string }[])[1];
      const proposal = await prisma.aiProposal.create({
        data: {
          conversationId: conversation.id,
          messageId,
          spaceId: space.id,
          kind: 'song',
          args: { kind: 'song', input: { title: 'New', artist: '' } },
          preview: { title: 'New', changes: [], warnings: [] },
          expiresAt: inHours(10),
        },
      });
      await prisma.aiRun.create({
        data: {
          workspaceId,
          memberId: person,
          messageId,
          model: 'test',
          promptVersion: 1,
          consentVersion: AI_CONSENT_VERSION,
          requestIds: [],
          tools: [],
          proposals: [],
          outcome: 'complete',
          reportReason: 'wrong',
          reportText: 'report-of-the-target',
        },
      });
      return {
        idea: notYet.id,
        firstSection: sections[0].id,
        chat: { conversationId: conversation.id, messageId },
        answered: planned.replies[0],
        plannedFor: planned,
        deleted: { ...notYet, id: randomUUID(), dedupeKey: 'deleted' },
        cast,
        eventAt: space.eventAt,
        folder,
        picture,
        takenAway,
        justSet,
        suggested: choosing.times[1],
        otherTime: other.times[0],
        ids: {
          workspaceId,
          spaceId: space.id,
          memberId: person,
          songId: inLineup.id,
          sectionId: sections[1].id,
          rehearsalId: planned.id,
          pollId: choosing.id,
          timeId: choosing.times[0],
          proposalId: proposal.id,
          code: 'invite-of-the-club',
          token: 'calendar-of-the-target',
          invitationId,
          requestId,
          albumId: album.id,
          portionId,
          pictureId,
          size: 'small',
        },
      };
    };

    first = await build(here.id, 'First show', own.showAdmin, [
      target,
      own.inShow,
      helped,
    ]);
    const people = [target, helped];
    over = await build(here.id, 'Old show', own.pastAdmin, people, -24 * 7);
    elsewhere = {
      show: (
        await build(here.id, 'Second show', elsewhereAdmin, [], 24 * 7, true)
      ).ids,
      club: (await build(there.id, 'Third show', own.otherAdmin, [])).ids,
    };
    await prisma.member.update({
      where: { id: target },
      data: { calendarToken: first.ids.token },
    });
    const line = { kind: 'show-deleted', actorName: 'Somebody' };
    await prisma.clubEvent.createMany({
      data: [
        { ...line, workspaceId: here.id, subject: 'history-of-the-club' },
        { ...line, workspaceId: there.id, subject: 'Third show' },
      ],
    });
  }
});
