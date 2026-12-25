import type { BetaMessageParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { AccessService } from '../src/common/access.service';
import { endAiChats } from '../src/common/ai-chats';
import { NOTHING_LEFT_OUT } from '../src/common/json-columns';
import { ENV } from '../src/config/env';
import type { Env } from '../src/config/env';
import { AI_CONSENT_VERSION, AI_LIMITS } from '../src/contracts/ai';
import type {
  AiConversationDto,
  AiHistoryDto,
  AiProposalDto,
  AiReportDto,
  AiRunEvent,
  AiStatusDto,
  AiToolName,
  StartAiRunInput,
} from '../src/contracts/ai';
import { LIMITS } from '../src/contracts/api';
import type { ProblemDto } from '../src/contracts/api';
import {
  DAY,
  HOUR,
  MINUTE,
  addDaysYmd,
  songDedupeKey,
  todayYmd,
  zonedToInstant,
} from '../src/contracts/logic';
import type { PrismaService } from '../src/database/prisma.service';
import type { Member, Space, Workspace } from '../src/generated/prisma/client';
import { AiActiveRuns } from '../src/modules/ai/ai-active-runs';
import { AiChatsService } from '../src/modules/ai/ai-chats.service';
import { AI_CLIENT } from '../src/modules/ai/ai-client';
import type { AiClient } from '../src/modules/ai/ai-client';
import { runLoop } from '../src/modules/ai/ai-loop';
import type { LoopInput } from '../src/modules/ai/ai-loop';
import { AiSettingsService } from '../src/modules/ai/ai-settings.service';
import { AiModule } from '../src/modules/ai/ai.module';
import { SongsService } from '../src/modules/lineup/songs.service';
import { RealtimeHub } from '../src/modules/realtime/realtime.hub';
import { resetDb } from './helpers/db';
import { addPerson, createClub, createShow } from './helpers/factory';
import {
  lastQuestion,
  startFakeAnthropic,
  toolResults,
} from './helpers/fake-anthropic';
import type { FakeReply, FakeRequest } from './helpers/fake-anthropic';
import { TEST_ORIGIN, http, loginAs } from './helpers/http';
import { createTestApp } from './helpers/test-app';

/*
 * Lossify AI against a scripted Messages API on localhost. Nothing here reaches the internet or a model.
 * After every test, everything that was sent is searched for names, emails, ids and links.
 */

const TZ = 'Asia/Ho_Chi_Minh';
const PEOPLE = {
  admin: { email: 'root@lossify.local', name: 'Chu Lê Đức Anh' },
  lead: { email: 'lead@lossify.local', name: 'Tam Lê' },
  linh: { email: 'linh@lossify.local', name: 'Nguyễn Khánh Linh' },
  viet: { email: 'viet@lossify.local', name: 'Đỗ Quốc Việt' },
} as const;
type Who = keyof typeof PEOPLE;
const RECORDING = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const NOTE = 'Linh always comes late';

describe('Lossify AI (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let origin: string;
  let fake: Awaited<ReturnType<typeof startFakeAnthropic>>;
  /** Replies in order; a run that asks for more than the test planned gets a plain "ok". */
  let script: (
    FakeReply | ((request: FakeRequest) => FakeReply | Promise<FakeReply>)
  )[] = [];

  const cookies = {} as Record<Who, string>;
  const members = {} as Record<Who, Member>;
  let club: Workspace;
  let show: Space;
  let songs: Record<'demo' | 'mix' | 'idea', string>;

  beforeAll(async () => {
    fake = await startFakeAnthropic((request) => {
      const next = script.shift() ?? { text: 'ok' };
      return typeof next === 'function' ? next(request) : next;
    });
    process.env.ANTHROPIC_API_KEY = 'test-key';
    process.env.AI_BASE_URL = fake.url;
    ({ app, prisma } = await createTestApp());
    await app.listen(0);
    const { port } = app.getHttpServer().address() as AddressInfo;
    origin = `http://127.0.0.1:${port}`;

    await resetDb(prisma);
    club = await createClub(prisma);
    for (const who of Object.keys(PEOPLE) as Who[]) {
      const role = who === 'admin' ? 'admin' : 'member';
      const person = { ...PEOPLE[who], role } as const;
      members[who] = (await addPerson(prisma, club.id, person)).member;
      cookies[who] = await loginAs(app, PEOPLE[who].email);
    }
  });

  beforeEach(async () => {
    script = [];
    fake.requests.length = 0;
    await prisma.aiRun.deleteMany();
    await prisma.aiConversation.deleteMany();
    await prisma.aiConsent.deleteMany();
    await prisma.space.deleteMany();
    await prisma.availabilitySlot.deleteMany();
    await prisma.freeTimeHelp.deleteMany();
    await prisma.workspace.update({
      where: { id: club.id },
      data: { aiEnabled: true, aiAllowed: true },
    });
    await prisma.user.updateMany({ data: { aiExcluded: false } });
    await prisma.user.update({
      where: { id: members.viet.userId! },
      data: { aiExcluded: true },
    });
    await prisma.aiConsent.createMany({
      data: Object.values(members).map((m) => ({
        memberId: m.id,
        textVersion: AI_CONSENT_VERSION,
      })),
    });
    await seedShow();
  });

  afterEach(() => {
    for (const request of fake.requests) {
      expectNothingPrivate(request.raw);
      expectEveryCallAnswered(request.body.messages);
    }
  });

  afterAll(async () => {
    await app.close();
    await fake.close();
  });

  async function seedShow() {
    show = await createShow(prisma, club.id, {
      name: 'Acoustic Night',
      admins: [members.lead.id],
      members: [members.linh.id, members.viet.id],
    });
    const make = async (
      title: string,
      parts: [string, Member[]][],
      tone: string | null,
    ) =>
      (
        await prisma.spaceSong.create({
          data: {
            spaceId: show.id,
            title,
            artist: 'Ngọt',
            dedupeKey: songDedupeKey(title, 'Ngọt'),
            recordingUrl: RECORDING,
            durationSec: 215,
            tone,
            tempo: 92,
            meter: '6/8',
            notes: NOTE,
            proposedById: members.linh.id,
            parts: parts.map(([name, people]) => ({
              id: randomUUID(),
              name,
              memberIds: people.map((p) => p.id),
            })),
          },
        })
      ).id;
    songs = {
      demo: await make(
        'Lần Cuối',
        [
          ['Vocals', [members.linh]],
          ['Bass', [members.viet]],
        ],
        'G',
      ),
      mix: await make('Em Dạo Này', [['Vocals', []]], null),
      idea: await make('Tàu Lượn', [], null),
    };
    const lineup = [
      { id: randomUUID(), name: 'Demo', songIds: [songs.demo] },
      { id: randomUUID(), name: 'Mixing', songIds: [songs.mix] },
    ];
    await prisma.space.update({ where: { id: show.id }, data: { lineup } });
  }

  function expectNothingPrivate(raw: string) {
    for (const { name, email } of Object.values(PEOPLE)) {
      expect(raw).not.toContain(name);
      expect(raw).not.toContain(email);
    }
    for (const secret of ['Linh', 'Quốc Việt', '@lossify', 'youtube', NOTE])
      expect(raw).not.toContain(secret);
    expect(raw).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/);
  }

  function expectEveryCallAnswered(messages: BetaMessageParam[]) {
    messages.forEach(({ role, content }, i) => {
      if (role !== 'assistant' || typeof content === 'string') return;
      const calls = content.filter((b) => b.type === 'tool_use');
      const next = messages[i + 1]?.content ?? [];
      const answers = (typeof next === 'string' ? [] : next).flatMap((b) =>
        b.type === 'tool_result' ? [b.tool_use_id] : [],
      );
      expect(answers).toEqual(calls.map((c) => c.id));
    });
  }

  const url = (path = '') => `/api/workspaces/${club.id}/ai${path}`;
  const as = (who: Who) => http(app, cookies[who]);

  function start(
    who: Who,
    body: StartAiRunInput,
    signal?: AbortSignal,
    server = origin,
  ) {
    return fetch(server + url('/runs'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: TEST_ORIGIN,
        Cookie: cookies[who],
      },
      body: JSON.stringify(body),
      signal,
    });
  }

  /** One whole answer: its events and what the person ends up reading. */
  async function ask(
    who: Who,
    message: string,
    more: Partial<StartAiRunInput> = {},
  ) {
    const res = await start(who, {
      message,
      spaceId: show.id,
      language: 'en',
      ...more,
    });
    if (res.status !== 200)
      throw new Error(`${res.status} ${await res.text()}`);
    const events = (await res.text())
      .split('\n\n')
      .filter((line) => line.startsWith('data: '))
      .map((line) => JSON.parse(line.slice(6)) as AiRunEvent);
    const pick = <T extends AiRunEvent['type']>(type: T) =>
      events.filter(
        (e): e is Extract<AiRunEvent, { type: T }> => e.type === type,
      );
    return {
      events,
      text: pick('text')
        .map((e) => e.delta)
        .join(''),
      proposals: pick('proposal').map((e) => e.proposal),
      conversationId: pick('started')[0].conversationId,
      messageId: pick('started')[0].messageId,
      done: pick('done')[0],
    };
  }

  const call = (name: AiToolName, input: unknown = {}): FakeReply => ({
    tools: [{ name, input }],
  });
  /** A reply that calls a tool with codes read from the get_show result right before it. */
  const callWithShow =
    (
      name: AiToolName,
      input: (codes: { song: (title: string) => string }) => object,
    ) =>
    (request: FakeRequest): FakeReply => {
      const text = JSON.stringify(toolResults(request.body.messages));
      const song = (title: string) =>
        new RegExp(`"song":"(S\\d+)","title":"${title}"`).exec(text)?.[1] ??
        'S999';
      return call(name, input({ song }));
    };
  const lastResult = () => {
    const results = toolResults(fake.requests.at(-1)?.body.messages ?? []);
    return results.at(-1) as {
      name: string;
      isError: boolean;
      result: Record<string, unknown>;
    };
  };
  const transcriptOf = async (id: string) =>
    (await prisma.aiConversation.findUniqueOrThrow({ where: { id } }))
      .transcript as unknown as BetaMessageParam[];
  const problem = async (res: Response) => (await res.json()) as ProblemDto;

  describe('who may use it', () => {
    it('needs the server key, the club switch and a personal agreement', async () => {
      await prisma.aiConsent.deleteMany();
      const status = (await as('linh').get(url())).body as AiStatusDto;
      expect(status).toEqual({
        configured: true,
        enabled: true,
        consentedAt: null,
        excluded: false,
        model: 'claude-opus-5-6',
        messagesLeftToday: 40,
      });

      let res = await start('linh', { message: 'Hi' });
      expect(res.status).toBe(403);
      expect(res.headers.get('content-type')).toContain('problem+json');
      expect((await problem(res)).code).toBe('ai/consent-required');

      const young = { consent: true, consentVersion: AI_CONSENT_VERSION };
      expect((await as('linh').put(url('/me'), young)).status).toBe(422);
      const agreed = await as('linh').put(url('/me'), {
        ...young,
        adult: true,
      });
      expect((agreed.body as AiStatusDto).consentedAt).not.toBeNull();
      expect((await ask('linh', 'Hi')).done.outcome).toBe('complete');

      await as('linh').put(url('/me'), { consent: false });
      res = await start('linh', { message: 'Hi' });
      expect((await problem(res)).code).toBe('ai/consent-required');
      // Proof of the agreement stays, with the moment it ended.
      const proof = await prisma.aiConsent.findFirstOrThrow({
        where: { memberId: members.linh.id },
      });
      expect(proof.withdrawnAt).not.toBeNull();

      await prisma.workspace.update({
        where: { id: club.id },
        data: { aiEnabled: false },
      });
      res = await start('lead', { message: 'Hi' });
      expect(res.status).toBe(403);
      expect((await problem(res)).code).toBe('ai/unavailable');
      expect(fake.requests).toHaveLength(1);
    });

    it('is off in a club that may not use the key, whatever its admin chose', async () => {
      await prisma.workspace.update({
        where: { id: club.id },
        data: { aiAllowed: false },
      });
      const status = (await as('admin').get(url())).body as AiStatusDto;
      expect(status).toMatchObject({ configured: false, model: null });
      const res = await start('lead', { message: 'Hi' });
      expect(res.status).toBe(403);
      expect(await problem(res)).toMatchObject({
        code: 'ai/unavailable',
        detail:
          "Lossify AI isn't set up for this club. Everything else still works.",
      });
      expect(fake.requests).toHaveLength(0);
    });

    it('says so when the server has no key', async () => {
      const access = app.get(AccessService);
      const settings = new AiSettingsService(
        prisma,
        access,
        app.get(AiActiveRuns),
        app.get<Env>(ENV),
        null,
      );
      const { userId, workspaceId } = members.linh;
      if (!userId) throw new Error('not signed in');
      const status = await settings.status(userId, workspaceId);
      expect(status).toMatchObject({ configured: false, model: null });
      await expect(
        settings.assertMayRun(await access.workspace(userId, workspaceId)),
      ).rejects.toMatchObject({ status: 503, code: 'ai/unavailable' });
    });

    it('is closed to strangers and other sites', async () => {
      const init = { method: 'POST', body: '{"message":"Hi"}' };
      const headers = { 'Content-Type': 'application/json' };
      const evil = await fetch(origin + url('/runs'), {
        ...init,
        headers: { ...headers, Cookie: cookies.linh, Origin: 'https://x.test' },
      });
      expect(evil.status).toBe(403);
      const anonymous = await fetch(origin + url('/runs'), {
        ...init,
        headers: { ...headers, Origin: TEST_ORIGIN },
      });
      expect(anonymous.status).toBe(401);
      const other = await createShow(prisma, club.id, { name: 'Secret' });
      const hidden = await start('linh', { message: 'Hi', spaceId: other.id });
      expect(hidden.status).toBe(404);

      // Someone in two clubs cannot take a show of one into the chat of the other.
      const club2 = await createClub(prisma, 'Other club');
      const { userId, email } = members.linh;
      const twin = await prisma.member.create({
        data: { workspaceId: club2.id, userId, email, capabilities: [] },
      });
      const away = await createShow(prisma, club2.id, { members: [twin.id] });
      const mixed = await start('linh', { message: 'Hi', spaceId: away.id });
      expect(mixed.status).toBe(404);
      await prisma.workspace.delete({ where: { id: club2.id } });
      expect(fake.requests).toHaveLength(0);
    });

    const used = (who: Who, count: number, tokens = 0) =>
      prisma.aiRun.createMany({
        data: Array.from({ length: count }, () => ({
          workspaceId: club.id,
          memberId: members[who].id,
          userId: members[who].userId,
          messageId: 'x',
          model: 'm',
          promptVersion: 1,
          consentVersion: 1,
          requestIds: [],
          tools: [],
          proposals: [],
          inputTokens: tokens,
          outcome: 'complete',
        })),
      });

    async function leaveAndJoinAgain(who: Who) {
      await prisma.workspace.update({
        where: { id: club.id },
        data: {
          inviteCode: 'come-back',
          inviteExpiresAt: new Date(Date.now() + DAY),
        },
      });
      const { id, userId } = members[who];
      const left = `/api/workspaces/${club.id}/members/${id}`;
      expect((await as(who).delete(left)).status).toBe(204);
      expect((await as(who).post('/api/join/come-back')).status).toBe(201);
      members[who] = await prisma.member.findFirstOrThrow({
        where: { workspaceId: club.id, userId },
      });
      expect(members[who].id).not.toBe(id);
      await as(who).put(url('/me'), {
        consent: true,
        consentVersion: AI_CONSENT_VERSION,
        adult: true,
      });
    }

    it('counts the messages of a day by person, whatever they delete, leave or join', async () => {
      await used('viet', 39);
      expect((await ask('viet', 'Hi')).done.messagesLeftToday).toBe(0);
      const expectRefused = async (server?: string) => {
        const res = await start('viet', { message: 'Hi' }, undefined, server);
        expect(res.status).toBe(429);
        expect(await problem(res)).toMatchObject({
          code: 'ai/limit-reached',
          reason: 'ai/max-today',
          values: { max: 40 },
        });
      };
      await expectRefused();

      expect((await as('viet').delete(url('/history'))).status).toBe(204);
      await expectRefused();
      await leaveAndJoinAgain('viet');
      await expectRefused();

      const restarted = await createTestApp();
      await restarted.app.listen(0);
      const { port } = restarted.app.getHttpServer().address() as AddressInfo;
      await expectRefused(`http://127.0.0.1:${port}`);
      await restarted.app.close();
      expect(fake.requests).toHaveLength(1);
    });

    it('leaves a person out who asked for it, also after they left and joined again', async () => {
      await as('viet').put(url('/me'), { excluded: true });
      await leaveAndJoinAgain('viet');
      const status = (await as('viet').get(url())).body as AiStatusDto;
      expect(status.excluded).toBe(true);
      await prisma.spaceMember.create({
        data: { spaceId: show.id, memberId: members.viet.id },
      });
      script = [call('get_show')];
      await ask('lead', 'Who is in this show?');
      expect(lastResult().result).toMatchObject({ peopleWhoOptedOut: 1 });
    });

    it('leaves most of the month to others', async () => {
      await used('linh', 1, 1_999_999);
      expect((await ask('linh', 'Hi')).done.outcome).toBe('complete');
      await as('linh').delete(url('/history'));
      const res = await start('linh', { message: 'Hi' });
      expect(res.status).toBe(429);
      expect(await problem(res)).toMatchObject({
        code: 'ai/limit-reached',
        reason: 'ai/share',
        values: { from: expect.stringMatching(/^\d{4}-\d\d-01$/) as string },
        detail: expect.stringMatching(
          /You can use it again from 1 [A-Z][a-z]+\.$/,
        ) as string,
      });
      expect((await ask('lead', 'Hi')).done.outcome).toBe('complete');
    });

    it('stops everybody when the budget of the month is used', async () => {
      await ask('linh', 'Hi');
      await prisma.aiRun.updateMany({ data: { inputTokens: 10_000_000 } });
      const res = await start('lead', { message: 'Hi' });
      expect(res.status).toBe(503);
      expect(await problem(res)).toMatchObject({
        code: 'ai/unavailable',
        reason: 'ai/budget',
      });
    });
  });

  describe('one answer', () => {
    it('runs tools, streams the answer and keeps the chat', async () => {
      script = [
        { text: 'Let me look.', ...call('get_my_schedule') },
        {
          text: ['You sing ', 'Lần Cuối.'],
          usage: { input: 20, output: 30, cached: 900 },
        },
      ];
      const answer = await ask('linh', 'What should I practise?');

      const types = answer.events.map((e) => e.type);
      // However many pieces the text came in.
      expect(types.filter((t, i) => t !== types[i - 1])).toEqual([
        'started',
        'text',
        'tool',
        'text',
        'done',
      ]);
      expect(answer.text).toBe('Let me look.\n\nYou sing Lần Cuối.');
      expect(answer.done).toEqual({
        type: 'done',
        outcome: 'complete',
        messagesLeftToday: 39,
      });

      const [first, second] = fake.requests;
      expect(first.headers['x-api-key'] ?? first.headers.authorization).toMatch(
        /test-key/,
      );
      expect(first.headers['anthropic-beta']).toBe(
        'server-side-fallback-2026-07-01',
      );
      expect(first.body).toMatchObject({
        model: 'claude-opus-5-6',
        max_tokens: 4000,
        stream: true,
        fallbacks: 'default',
        output_config: { effort: 'low' },
        metadata: {
          user_id: expect.stringMatching(/^[0-9a-f]{64}$/) as string,
        },
      });
      for (const never of ['thinking', 'tool_choice', 'temperature'])
        expect(first.body).not.toHaveProperty(never);
      expect(first.body.tools).toHaveLength(11);
      for (const tool of first.body.tools)
        expect(tool.eager_input_streaming).toBe(true);
      // Nothing that changes from day to day or person to person in the cached part.
      expect(first.body.system[0].text).not.toMatch(/20\d\d-\d\d|P1,/);

      // The second request is the first one plus what happened since, byte for byte.
      expect(second.body.messages[0]).toEqual(first.body.messages[0]);
      expect(second.body.messages[1].content).toMatchObject([
        { type: 'thinking', signature: 'sig_1' },
        { type: 'text', text: 'Let me look.' },
        { type: 'tool_use', name: 'get_my_schedule', input: {} },
      ]);
      expect(lastResult().result).toMatchObject({
        person: 'P1',
        shows: [
          { show: 'V1', mySongs: [{ title: 'Lần Cuối', myParts: ['Vocals'] }] },
        ],
      });

      const stored = (await as('linh').get(url('/conversation')))
        .body as AiConversationDto;
      expect(stored.id).toBe(answer.conversationId);
      expect(stored.messages).toMatchObject([
        { role: 'user', text: 'What should I practise?', outcome: null },
        {
          id: answer.messageId,
          role: 'assistant',
          text: answer.text,
          tools: [{ name: 'get_my_schedule', state: 'done' }],
          outcome: 'complete',
        },
      ]);
      expect((await as('lead').get(url('/conversation'))).text).toBe('null');

      const run = await prisma.aiRun.findFirstOrThrow();
      expect(run).toMatchObject({
        memberId: members.linh.id,
        messageId: answer.messageId,
        model: 'claude-opus-5-6',
        tools: ['get_my_schedule'],
        inputTokens: 120,
        cachedTokens: 900,
        outputTokens: 80,
        outcome: 'complete',
      });
      expect(run.requestIds).toHaveLength(2);
      expect(JSON.stringify(run)).not.toContain('practise');
    });

    it('finishes a sentence before it looks something up', async () => {
      script = [
        { text: 'I will ask P1', ...call('get_my_schedule') },
        { text: 'Done.' },
      ];
      const { events } = await ask('linh', 'Hi');
      const firstTool = events.findIndex((e) => e.type === 'tool');
      const before = events
        .slice(0, firstTool)
        .map((e) => (e.type === 'text' ? e.delta : ''));
      expect(before.join('')).toBe(`I will ask ${PEOPLE.linh.name}`);
    });

    it('answers with an event stream that proxies do not hold back', async () => {
      const res = await start('linh', { message: 'Hi' });
      expect(res.headers.get('content-type')).toContain('text/event-stream');
      expect(res.headers.get('x-accel-buffering')).toBe('no');
      await res.text();
    });

    it('sends codes for names and gives the names back, wherever the text is cut', async () => {
      script = [
        call('get_show'),
        (request) => {
          const [show] = toolResults(request.body.messages);
          const { people } = show.result as { people: { person: string }[] };
          expect(people.map((p) => p.person).sort()).toEqual(['P1', 'P2']);
          return { text: ['P', '2 sings', ', not P', '1', '. P', '12 is new'] };
        },
      ];
      const answer = await ask(
        'lead',
        'Is Khánh Linh or linh@lossify.local on?',
      );
      expect(
        JSON.stringify(toolResults(fake.requests[1].body.messages)),
      ).toContain('"tempo":92,"timeSignature":"6/8"');
      const [context, question] = fake.requests[0].body.messages[0].content as {
        text: string;
      }[];
      expect(context.text).toContain('You are talking to P1, a club member.');
      expect(context.text).toContain('Show V1 is on their screen.');
      expect(question.text).toBe('Is P2 or [email removed] on?');
      expect(answer.text).toBe(
        'Nguyễn Khánh Linh sings, not Tam Lê. P12 is new',
      );
    });

    it('tells nobody who is behind a name or an address that the app does not show them', async () => {
      const read = async (who: Who, message: string) => {
        script = [
          ({ body }) => ({ text: `I read: ${lastQuestion(body.messages)}` }),
        ];
        return (await ask(who, message, { spaceId: undefined })).text;
      };
      const typed = 'Hỏi Tam, Quốc Việt, lead@lossify.local nhé';
      expect(await read('admin', typed)).toBe(
        'I read: Hỏi Tam Lê, a member who opted out, Tam Lê nhé',
      );
      // Whoever runs a show that is ahead sees every name, and no address but their own.
      const typedByLead = 'Hỏi Đức Anh, linh@lossify.local';
      expect(await read('lead', typedByLead)).toBe(
        'I read: Hỏi Chu Lê Đức Anh, [email removed]',
      );
      await prisma.space.update({
        where: { id: show.id },
        data: { eventAt: new Date(Date.now() - 2 * DAY) },
      });
      expect(await read('lead', 'Hỏi Đức Anh, Khánh Linh')).toBe(
        'I read: Hỏi Đức Anh, Nguyễn Khánh Linh',
      );
      await prisma.spaceMember.deleteMany({
        where: { memberId: members.linh.id },
      });
      expect(await read('linh', typed)).toBe(
        'I read: Hỏi Tam, Quốc Việt, [email removed] nhé',
      );
      expect(fake.requests.at(-1)?.raw).not.toMatch(/Tam|Việt,/);
    });

    it('never shows who opted out, and does not go on with a chat that names them', async () => {
      script = [
        call('get_show'),
        (request) => {
          const text = JSON.stringify(toolResults(request.body.messages));
          expect(text).toContain('a member who opted out');
          expect(text).toContain('"peopleWhoOptedOut":1');
          return { text: 'ok' };
        },
      ];
      const first = await ask('lead', 'Is Đỗ Quốc Việt on bass?');
      const question = fake.requests[0].body.messages[0].content?.at(-1) as {
        text: string;
      };
      expect(question.text).toBe('Is a member who opted out on bass?');

      await as('linh').put(url('/me'), { excluded: true });
      const second = await ask('lead', 'And now?', {
        conversationId: first.conversationId,
      });
      expect(second.conversationId).not.toBe(first.conversationId);
      expect(fake.requests.at(-1)?.body.messages).toHaveLength(1);

      script = [call('get_my_schedule')];
      await ask('linh', 'What should I practise?');
      expect(lastResult().isError).toBe(true);
      expect(fake.requests.at(-1)?.raw).not.toContain('"P1');
    });

    it('goes on with the same chat, unchanged, until the prompt changes', async () => {
      const first = await ask('linh', 'Hi');
      const { conversationId } = first;
      const second = await ask('linh', 'Again', { conversationId });
      expect(second.conversationId).toBe(conversationId);
      const { messages } = fake.requests[1].body;
      expect(messages[0]).toEqual(fake.requests[0].body.messages[0]);
      expect(messages[1].content).toMatchObject([
        { type: 'thinking', signature: 'sig_1' },
        { type: 'text', text: 'ok' },
      ]);
      // The day and the page are the same: only the words are added.
      expect(messages[2].content).toEqual([{ type: 'text', text: 'Again' }]);

      await ask('linh', 'And here?', { conversationId, spaceId: undefined });
      expect(fake.requests[2].body.messages.at(-1)?.content).toHaveLength(2);

      await prisma.aiConversation.updateMany({ data: { promptVersion: 7 } });
      const other = await ask('linh', 'Hi', { conversationId });
      expect(other.conversationId).not.toBe(conversationId);
      expect(fake.requests[3].body.messages).toHaveLength(1);
      // Somebody else's chat is never opened.
      const foreign = await ask('lead', 'Hi', {
        conversationId: other.conversationId,
      });
      expect(foreign.conversationId).not.toBe(other.conversationId);
    });

    it('begins a new chat after the old one was ended, which stays what it was', async () => {
      const { conversationId } = await ask('linh', 'Hi');
      const other = await ask('lead', 'Hi');
      const find = (id: string) =>
        prisma.aiConversation.findUniqueOrThrow({ where: { id } });
      const before = await find(conversationId);
      await endAiChats(prisma, []);
      await endAiChats(prisma, [members.linh.id, members.viet.id]);
      // Not touched means not younger either: the last chat is found, and deleted, by that date.
      expect(await find(conversationId)).toEqual({
        ...before,
        promptVersion: 0,
      });
      const next = await ask('linh', 'Again', { conversationId });
      expect(next.conversationId).not.toBe(conversationId);
      const { conversationId: same } = await ask('lead', 'Again', {
        conversationId: other.conversationId,
      });
      expect(same).toBe(other.conversationId);
    });

    it('does not go on with what a club admin read once that role is gone', async () => {
      const setRole = async (role: string) => {
        const { id } = members.linh;
        const path = `/api/workspaces/${club.id}/members/${id}`;
        expect((await as('admin').patch(path, { role })).status).toBe(200);
      };
      await setRole('admin');
      script = [call('check_show')];
      const { conversationId } = await ask('linh', 'Who has no free time?');
      expect(lastResult().result).toHaveProperty('peopleWithoutFreeTime');

      // Taken away in the middle of an answer: that one looks nothing up any more.
      script = [
        async () => {
          await setRole('member');
          return call('check_show');
        },
      ];
      const running = await ask('linh', 'And now?', { conversationId });
      expect(running.conversationId).toBe(conversationId);
      expect(running.done.outcome).toBe('stopped');
      expect(running.events.some((e) => e.type === 'tool')).toBe(false);

      const next = await ask('linh', 'Who was it?', { conversationId });
      expect(next.conversationId).not.toBe(conversationId);
      expect(fake.requests.at(-1)?.body.messages).toHaveLength(1);
    });

    it.each(['is a day old', 'gets a date in the past'])(
      'does not go on with free time that a show admin read once the show %s',
      async (how) => {
        script = [call('find_times', { minutes: 90 })];
        const { conversationId } = await ask('lead', 'Who is free?');
        expect(lastResult().isError).toBe(false);
        // Another question changes nothing while the show is ahead.
        const more = await ask('lead', 'And after nine?', { conversationId });
        expect(more.conversationId).toBe(conversationId);

        const eventAt = new Date(Date.now() - DAY - MINUTE);
        if (how === 'is a day old') {
          await prisma.space.update({
            where: { id: show.id },
            data: { eventAt },
          });
          await prisma.aiConversation.update({
            where: { id: conversationId },
            data: { updatedAt: new Date(Date.now() - HOUR) },
          });
        } else {
          const { name, venue, description, version } = show;
          const res = await as('lead').patch(`/api/spaces/${show.id}`, {
            ...{ name, venue, description, version },
            eventAt: new Date(eventAt.getTime() - DAY).toISOString(),
          });
          expect(res.status).toBe(200);
        }
        const next = await ask('lead', 'Who was it?', { conversationId });
        expect(next.conversationId).not.toBe(conversationId);
        expect(fake.requests.at(-1)?.body.messages).toHaveLength(1);
        // The new chat is one like any other.
        const { conversationId: goesOn } = next;
        const last = await ask('lead', 'Hi', { conversationId: goesOn });
        expect(last.conversationId).toBe(goesOn);
      },
    );

    it('tells the model when its input or tool is wrong', async () => {
      script = [
        {
          tools: [
            { name: 'propose_key', json: '{"song":"S1","key":"loud"}' },
            { name: 'delete_show', input: {} },
          ],
        },
        call('get_show', { show: 'V9' }),
      ];
      const answer = await ask('lead', 'Hi');
      const [key, unknown] = toolResults(fake.requests[1].body.messages);
      expect(key.isError).toBe(true);
      expect(key.result).toEqual({
        error: 'Invalid input. key: Use a key like C, F#, Bb or Am',
      });
      expect(unknown.isError).toBe(true);
      expect(lastResult().result).toEqual({
        error: 'There is no show V9 in this chat.',
      });
      expect(answer.done.outcome).toBe('complete');
      expect(await prisma.aiProposal.count()).toBe(0);
    });
  });

  describe('answers that end early', () => {
    it('stops after six steps with every call answered', async () => {
      script = Array.from({ length: 9 }, () => call('check_show'));
      const { done, conversationId } = await ask('lead', 'Loop');
      expect(done.outcome).toBe('step-limit');
      expect(fake.requests).toHaveLength(AI_LIMITS.steps);
      script = [];
      await ask('lead', 'Go on', { conversationId });
      expectEveryCallAnswered(await transcriptOf(conversationId));
    });

    it('runs twelve lookups at most and answers every further call', async () => {
      const look = { name: 'get_my_schedule' };
      script = [{ tools: Array(9).fill(look) }, { tools: Array(5).fill(look) }];
      const { done, events } = await ask('linh', 'Look up everything');
      expect(done.outcome).toBe('complete');
      const results = toolResults(fake.requests[2].body.messages);
      expect(results.map((r) => r.isError)).toEqual([
        ...Array<boolean>(12).fill(false),
        true,
        true,
      ]);
      expect(results[13].result).toBe('Not run: too many lookups.');
      const looked = events.filter((e) => e.type === 'tool');
      expect(looked).toHaveLength(2 * 12);
    });

    /** The loop by itself, with everything the test does not care about filled in. */
    const loop = (more: Partial<LoopInput>) =>
      runLoop({
        client: app.get<NonNullable<AiClient>>(AI_CLIENT),
        model: 'claude-opus-5-6',
        userHash: 'x',
        transcript: [{ role: 'user', content: 'Hi' }],
        signal: new AbortController().signal,
        onText: () => {},
        runTool: () => Promise.reject(new Error('not called')),
        ...more,
      });

    it('sends nothing more once the chat is very long', async () => {
      script = Array.from({ length: 9 }, () => ({
        tools: Array(3).fill({ name: 'get_show' }) as FakeReply['tools'],
      }));
      const transcript: BetaMessageParam[] = [{ role: 'user', content: 'Hi' }];
      const { outcome } = await loop({
        transcript,
        runTool: () =>
          Promise.resolve({ content: 'x'.repeat(40_000), isError: false }),
      });
      expect(outcome).toBe('step-limit');
      // 120,000 characters a step: the third request still fits, a fourth does not.
      expect(fake.requests).toHaveLength(3);
      expectEveryCallAnswered(transcript);
    });

    it('counts what was written before a stop', async () => {
      const written = 'Bạn hát bài Lần Cuối. '.repeat(100);
      script = [{ text: written, hang: true }];
      const stop = new AbortController();
      const result = await loop({
        signal: stop.signal,
        onText: () => stop.abort(),
      });
      expect(result.outcome).toBe('stopped');
      // The provider only said 1, as it does until an answer is complete.
      expect(result.outputTokens).toBe(written.length / 2);
    });

    it('leaves a refused question out of the chat', async () => {
      script = [{ text: 'ok' }, { text: 'I could', stop: 'refusal' }];
      const { conversationId } = await ask('linh', 'Hi');
      const before = await transcriptOf(conversationId);
      const refused = await ask('linh', 'Bad', { conversationId });
      expect(refused.done.outcome).toBe('refused');
      expect(await transcriptOf(conversationId)).toEqual(before);
      const stored = (await as('linh').get(url('/conversation')))
        .body as AiConversationDto;
      expect(stored.messages.at(-1)).toMatchObject({
        text: '',
        outcome: 'refused',
      });
    });

    it('never runs a call that was cut off', async () => {
      script = [
        {
          text: 'I will',
          tools: [{ name: 'propose_song', input: { title: 'X' } }],
          stop: 'max_tokens',
        },
      ];
      const { done, conversationId } = await ask('linh', 'Hi');
      expect(done.outcome).toBe('too-long');
      expect(await prisma.aiProposal.count()).toBe(0);
      expect((await transcriptOf(conversationId)).at(-1)).toEqual({
        role: 'assistant',
        content: [{ type: 'text', text: 'I will' }],
      });
    });

    it.each<[string, FakeReply, string, number]>([
      [
        'full',
        { error: { status: 529, type: 'overloaded_error' } },
        'busy',
        40,
      ],
      [
        'rate',
        { error: { status: 429, type: 'rate_limit_error' } },
        'busy',
        40,
      ],
      [
        'full mid-answer',
        { text: 'P1', streamError: 'overloaded_error' },
        'busy',
        40,
      ],
      [
        'spend limit',
        {
          error: {
            status: 429,
            type: 'rate_limit_error',
            code: 'enforced_spend_limit_reached',
          },
        },
        'spend-limit',
        40,
      ],
      [
        'no credit',
        { error: { status: 402, type: 'billing_error' } },
        'spend-limit',
        40,
      ],
      [
        'bad key',
        { error: { status: 401, type: 'authentication_error' } },
        'failed',
        39,
      ],
      ['bad schema', { stop: 'schema_enforcement_failed' }, 'failed', 39],
      [
        'context full',
        { stop: 'model_context_window_exceeded' },
        'too-long',
        39,
      ],
    ])('maps "%s"', async (_name, reply, outcome, left) => {
      script = [reply];
      const { done } = await ask('linh', 'Hi');
      expect(done).toMatchObject({ outcome, messagesLeftToday: left });
    });

    it('asks again when the input of a tool is not JSON', async () => {
      script = [
        { tools: [{ name: 'get_show', json: '{"a":}' }] },
        { text: 'Here it is.' },
      ];
      const { done, text } = await ask('linh', 'Hi');
      expect(done.outcome).toBe('complete');
      expect(text).toBe('Here it is.');
      expect(fake.requests[1].body.messages).toEqual(
        fake.requests[0].body.messages,
      );

      script = Array.from({ length: 9 }, () => ({
        tools: [{ name: 'get_show', json: '{"a":}' }],
      }));
      fake.requests.length = 0;
      expect((await ask('linh', 'Hi')).done.outcome).toBe('failed');
      expect(fake.requests).toHaveLength(AI_LIMITS.steps);
    });

    it('starts over after the provider rejected the chat', async () => {
      script = [{ error: { status: 400, type: 'invalid_request_error' } }];
      const { done, conversationId } = await ask('linh', 'Hi');
      expect(done.outcome).toBe('failed');
      const next = await ask('linh', 'Hi', { conversationId });
      expect(next.conversationId).not.toBe(conversationId);
    });

    it('ends when the time is up', async () => {
      script = [{ text: 'Thinking', hang: true }];
      const transcript: BetaMessageParam[] = [{ role: 'user', content: 'Hi' }];
      const result = await loop({
        transcript,
        signal: AbortSignal.timeout(200),
      });
      expect(result.outcome).toBe('step-limit');
      expect(transcript.at(-1)?.role).toBe('assistant');
    });

    it('drops the thoughts and calls of a model that handed over', async () => {
      script = [{ text: 'ok', handOverTo: 'claude-opus-5-5' }];
      const { done, conversationId } = await ask('linh', 'Hi');
      expect(done.outcome).toBe('complete');
      expect((await transcriptOf(conversationId))[1].content).toMatchObject([
        { type: 'fallback', to: { model: 'claude-opus-5-5' } },
        { type: 'text', text: 'ok' },
      ]);
      const run = await prisma.aiRun.findFirstOrThrow();
      expect(run.model).toBe('claude-opus-5-5');
    });

    it('does not call an empty answer complete', async () => {
      script = [{}];
      const { done, conversationId } = await ask('linh', 'Hi');
      expect(done.outcome).toBe('failed');
      expect(await transcriptOf(conversationId)).toHaveLength(1);

      // What was said before looking something up is not an answer either.
      script = [
        { text: 'Let me look', ...call('get_my_schedule') },
        { text: '' },
      ];
      expect((await ask('linh', 'Hi')).done.outcome).toBe('failed');
    });

    it('never sends an empty text back, which the provider refuses', async () => {
      script = [{ text: '', ...call('get_my_schedule') }, { text: 'ok' }];
      const { done } = await ask('linh', 'Hi');
      expect(done.outcome).toBe('complete');
      expect(fake.requests[1].body.messages[1].content).toMatchObject([
        { type: 'thinking' },
        { type: 'tool_use' },
      ]);
    });

    it('asks nothing when it was stopped before it began', async () => {
      const result = await loop({ signal: AbortSignal.abort() });
      expect(result.outcome).toBe('stopped');
      expect(fake.requests).toHaveLength(0);
    });

    it('writes one answer when the same person asks twice at once', async () => {
      const both = await Promise.all([
        start('linh', { message: 'Hi' }),
        start('linh', { message: 'Hi' }),
      ]);
      expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
      await Promise.all(both.map((r) => r.text()));
      expect(fake.requests).toHaveLength(1);
    });

    it('saves what it has when the server shuts down', async () => {
      const second = await createTestApp();
      await second.app.listen(0);
      const { port } = second.app.getHttpServer().address() as AddressInfo;
      script = [{ text: 'Half an answer.', hang: true }];
      const res = await start(
        'linh',
        { message: 'Hi' },
        undefined,
        `http://127.0.0.1:${port}`,
      );
      const body = res.text();
      await until(() => fake.requests.length === 1);
      await second.app.close();
      expect(await body).toContain('"outcome":"stopped"');
      const run = await prisma.aiRun.findFirstOrThrow();
      expect(run.outcome).toBe('stopped');
    });

    it('stops the model when the person leaves, one answer at a time', async () => {
      script = [
        call('get_my_schedule'),
        { text: ['You ', 'sing'], hang: true },
        { text: 'back' },
      ];
      const leave = new AbortController();
      const res = await start('linh', { message: 'Hi' }, leave.signal);
      const reader = (res.body as ReadableStream<Uint8Array>).getReader();
      let seen = '';
      while (!seen.includes('sing') && !seen.includes('You'))
        seen += Buffer.from((await reader.read()).value ?? []).toString();
      const { conversationId } = JSON.parse(seen.split('\n\n')[0].slice(6)) as {
        conversationId: string;
      };

      const second = await start('linh', { message: 'Hi' });
      expect(second.status).toBe(409);
      expect((await problem(second)).code).toBe('ai/busy');

      leave.abort();
      await reader.read().catch(() => undefined);
      await until(() => fake.requests[1].aborted);
      const next = await ask('linh', 'Go on', { conversationId });
      expect(next.conversationId).toBe(conversationId);
      expect(next.text).toBe('back');
      const outcomes = await prisma.aiRun.findMany({
        orderBy: { createdAt: 'asc' },
      });
      expect(outcomes.map((r) => r.outcome)).toEqual(['stopped', 'complete']);
    });

    it('stops at once when the agreement is withdrawn', async () => {
      script = [{ text: 'Well', hang: true }];
      const running = ask('linh', 'Hi');
      await until(() => fake.requests.length === 1);
      await as('linh').put(url('/me'), { consent: false });
      expect((await running).done.outcome).toBe('stopped');
      await until(() => fake.requests[0].aborted);
    });

    it.each<[string, () => Promise<unknown>]>([
      [
        'the club switched the AI off',
        () =>
          as('admin').patch(`/api/workspaces/${club.id}`, { aiEnabled: false }),
      ],
      [
        'the club may no longer use the key',
        () =>
          prisma.workspace.update({
            where: { id: club.id },
            data: { aiAllowed: false },
          }),
      ],
      [
        'the person was removed',
        () => prisma.member.delete({ where: { id: members.linh.id } }),
      ],
      [
        'the person signed out on all devices',
        () => as('linh').post('/api/auth/logout-everywhere'),
      ],
    ])('looks nothing up after %s', async (_name, change) => {
      script = [
        async () => {
          await change();
          return {
            tools: [{ name: 'get_my_schedule' }, { name: 'get_show' }],
          };
        },
      ];
      const { done, events } = await ask('linh', 'What should I practise?');
      await prisma.member.upsert({
        where: { id: members.linh.id },
        create: { ...members.linh, capabilities: [] },
        update: {},
      });
      cookies.linh = await loginAs(app, PEOPLE.linh.email);
      expect(done.outcome).toBe('stopped');
      expect(events.some((e) => e.type === 'tool')).toBe(false);
      expect(fake.requests).toHaveLength(1);
    });
  });

  describe('tools', () => {
    it('uses the rights the person has when it looks something up', async () => {
      const mine = await createShow(prisma, club.id, {
        name: 'Open Mic',
        members: [members.admin.id],
      });
      await prisma.spaceSong.create({
        data: {
          spaceId: mine.id,
          title: 'Lần Đầu',
          artist: 'Ngọt',
          dedupeKey: songDedupeKey('Lần Đầu', 'Ngọt'),
          parts: [],
        },
      });
      const role = (value: string) =>
        prisma.member.update({
          where: { id: members.admin.id },
          data: { role: value },
        });
      const found = () =>
        (lastResult().result.songs as { title: string }[]).map((s) => s.title);
      const search = call('search_songs', { query: 'lan' });

      script = [search];
      await ask('admin', 'Find it');
      expect(found()).toEqual(['Lần Đầu', 'Lần Cuối']);

      script = [
        async () => {
          await role('member');
          return search;
        },
      ];
      await ask('admin', 'Find it', { spaceId: mine.id });
      await role('admin');
      expect(found()).toEqual(['Lần Đầu']);
    });

    it('finds the songs that the search of the app finds', async () => {
      const search = (query: string) => call('search_songs', { query });
      script = [search('uon'), search('??'), search('Ngọt TÀU')];
      await ask('linh', 'Find it');
      const results = toolResults(fake.requests.at(-1)?.body.messages ?? []);
      // "uon" is inside "Lượn" but starts no word, and signs alone find nothing.
      expect(
        results.map((r) =>
          (r.result as { songs: { title: string }[] }).songs.map(
            (s) => s.title,
          ),
        ),
      ).toEqual([[], [], ['Tàu Lượn']]);
    });

    it('reads a show, its open points and the songs of the club', async () => {
      script = [
        call('get_show'),
        call('check_show'),
        call('list_rehearsals'),
        call('search_songs', { query: 'tau luon' }),
      ];
      await ask('lead', 'Everything');
      const results = toolResults(fake.requests.at(-1)?.body.messages ?? []);
      expect(results.map((r) => r.isError)).toEqual([
        false,
        false,
        false,
        false,
      ]);
      expect(results[0].result).toMatchObject({
        name: 'Acoustic Night',
        personIsShowAdmin: true,
        sections: [
          {
            name: 'Demo',
            songs: [{ number: 1, title: 'Lần Cuối', key: 'G', length: '3:35' }],
          },
          { name: 'Mixing' },
        ],
        ideas: [{ title: 'Tàu Lượn' }],
      });
      expect(results[1].result).toMatchObject({
        songsInLineup: 2,
        partsNobodyIsOn: [{ title: 'Em Dạo Này', part: 'Vocals' }],
        songsWithoutKey: [{ title: 'Em Dạo Này' }],
        peopleWithoutFreeTime: [expect.stringMatching(/^P\d$/)],
      });
      expect(results[3].result).toMatchObject({
        songs: [{ title: 'Tàu Lượn', hasRecording: true }],
      });
    });

    it('tells who answered a rehearsal to show admins only', async () => {
      const startsAt = new Date(Date.now() + DAY);
      await prisma.rehearsal.create({
        data: {
          spaceId: show.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 3_600_000),
          location: 'P.101',
          fullCast: true,
          songIds: [],
          replies: {
            create: [
              { memberId: members.lead.id, reply: 'no' },
              { memberId: members.linh.id, reply: 'late' },
            ],
          },
        },
      });
      const seenBy = async (who: Who) => {
        script = [call('list_rehearsals')];
        await ask(who, 'Who comes?');
        return (lastResult().result as { rehearsals: object[] }).rehearsals[0];
      };

      const all = await seenBy('lead');
      expect(all).toMatchObject({
        answers: {
          yes: [],
          late: [expect.any(String)],
          no: [expect.any(String)],
        },
      });
      const own = await seenBy('linh');
      expect(own).toMatchObject({ answerOfThePersonAsking: 'late' });
      expect(own).not.toHaveProperty('answers');
    });

    it('knows which times there are to choose from, and of the answers only whether the person asking has given theirs', async () => {
      const inDays = (days: number) => new Date(Date.now() + days * DAY);
      const { lead, linh, viet } = members;
      await prisma.rehearsalPoll.create({
        data: {
          ...{ spaceId: show.id, state: 'open', minutes: 90 },
          ...{ songIds: [songs.demo], location: 'P.101', note: NOTE },
          answerBy: '2027-01-02',
          times: {
            create: [
              {
                startsAt: inDays(2),
                answers: {
                  create: [
                    { memberId: linh.id, reply: 'no' },
                    { memberId: viet.id, reply: 'late', setById: lead.id },
                  ],
                },
              },
              { startsAt: inDays(3), suggestedById: linh.id },
            ],
          },
        },
      });
      const seenBy = async (who: Who, tool: AiToolName) => {
        script = [call(tool)];
        await ask(who, 'What is planned?');
        const { result } = lastResult();
        const from = result as { shows?: object[] };
        const [polls] = [from.shows?.[0] ?? result].map(
          (at) => (at as { choosingTime: object[] }).choosingTime,
        );
        expect(polls).toHaveLength(1);
        expect(JSON.stringify(polls)).not.toMatch(/P\d|late|"no"|yes|count/);
        return polls[0];
      };
      const facts = {
        ...{ wholeCast: false, place: 'P.101', answerBy: '2027-01-02' },
        times: Array(2).fill(expect.stringMatching(/^\w{3} [\d-]+ [\d:-]+$/)),
      };
      const all = await seenBy('lead', 'list_rehearsals');
      expect(all).toMatchObject({ ...facts, songs: [{ title: 'Lần Cuối' }] });
      // Nobody needs the lead there.
      expect(all).not.toHaveProperty('iAnswered');
      for (const tool of ['list_rehearsals', 'get_my_schedule'] as const)
        expect(await seenBy('linh', tool)).toMatchObject({
          ...facts,
          iAnswered: 'some times',
        });
      // Viet is left out of everything the assistant reads.
      expect(await seenBy('viet', 'list_rehearsals')).not.toHaveProperty(
        'iAnswered',
      );

      const open = async () => {
        script = [call('check_show')];
        await ask('lead', 'What is missing?');
        return lastResult().result.songsNotInAnUpcomingRehearsal;
      };
      expect(await open()).toMatchObject([{ title: 'Em Dạo Này' }]);
      // With the whole show every song is rehearsed.
      const whole = (fullCast: boolean) =>
        prisma.rehearsalPoll.updateMany({ data: { fullCast } });
      await whole(true);
      expect(await open()).toEqual([]);
      await whole(false);
      const [first, second] = await prisma.pollTime.findMany();
      await prisma.pollTime.delete({ where: { id: first.id } });
      await prisma.pollTime.update({
        where: { id: second.id },
        data: { startsAt: inDays(-1) },
      });
      expect(await open()).toHaveLength(2);
      await prisma.rehearsalPoll.deleteMany();
    });

    it('finds times for show admins only, as counts and codes', async () => {
      const day = addDaysYmd(todayYmd(TZ), 2);
      const at = (hm: string) => zonedToInstant(day, hm, TZ);
      const free = (who: Who, from: string, to: string) => ({
        memberId: members[who].id,
        startsAt: at(from),
        endsAt: at(to),
      });
      // Free during the show and the day after it too: not a time to rehearse for it.
      await prisma.space.update({
        where: { id: show.id },
        data: { eventAt: at('21:30') },
      });
      await prisma.availabilitySlot.create({
        data: {
          memberId: members.linh.id,
          startsAt: new Date(at('19:00').getTime() + DAY),
          endsAt: new Date(at('22:00').getTime() + DAY),
        },
      });
      await prisma.availabilitySlot.createMany({
        data: [
          free('lead', '18:00', '22:00'),
          free('linh', '19:00', '21:07'),
          free('viet', '18:03', '22:00'),
        ],
      });
      script = [call('find_times', { minutes: 120 })];
      await ask('lead', 'When can everyone meet?');
      expect(lastResult().result).toMatchObject({
        peopleNeeded: 2,
        neededWhoOptedOut: 1,
      });
      const { bestTimes } = lastResult().result as {
        bestTimes: { when: string; free: number; missing: string[] }[];
      };
      expect(bestTimes[0].when).toContain(`${day} 19:00-21:00`);
      expect(bestTimes[0]).toMatchObject({ free: 2, missing: [] });
      for (const { when } of bestTimes) {
        expect(when).toContain(day);
        expect(when.slice(-5) <= '21:30').toBe(true);
      }
      // The blocks people marked stay here.
      expect(fake.requests.at(-1)?.raw).not.toMatch(/21:07|18:03/);

      script = [call('find_times', { minutes: 120 })];
      await ask('linh', 'When can everyone meet?');
      expect(lastResult()).toMatchObject({
        isError: true,
        result: { error: 'Only show admins and club admins can do this.' },
      });
    });

    it('never gets that somebody else filled in free time, who it was or which times', async () => {
      const day = addDaysYmd(todayYmd(TZ), 2);
      const at = (hm: string) => zonedToInstant(day, hm, TZ);
      await prisma.availabilitySlot.create({
        data: {
          memberId: members.linh.id,
          startsAt: at('19:00'),
          endsAt: at('21:00'),
        },
      });
      await prisma.freeTimeHelp.create({
        data: {
          memberId: members.linh.id,
          writers: [{ memberId: members.lead.id, name: 'Quang Helper' }],
          before: [
            { start: at('08:09').getTime(), end: at('11:13').getTime() },
          ],
          at: new Date(),
        },
      });
      script = [
        call('find_times', { minutes: 60 }),
        call('check_show'),
        call('get_my_schedule'),
      ];
      await ask('lead', 'Who filled in the free time of others?');
      script = [call('get_my_schedule')];
      await ask('linh', 'Who filled in my free time?');
      const sent = fake.requests.map((r) => r.raw).join();
      expect(sent).toContain('bestTimes');
      expect(sent).not.toMatch(/Helper|08:09|11:13|writers|help\\*"/);
      expect(sent).not.toContain(at('08:09').toISOString());
      expect(sent).not.toContain(String(at('08:09').getTime()));
    });

    it('never gets that a show has pictures, or where they are', async () => {
      const driveId = 'made-up-picture-of-the-show';
      const files = [{ driveId, resourceKey: 'made-up-key' }];
      await prisma.pictureAlbum.createMany({
        data: [
          { spaceId: show.id, name: 'Tên của album', files },
          { spaceId: show.id, folderId: 'made-up-folder-of-it', files: [] },
        ],
      });
      // People sort them, the person who asks too.
      await prisma.pictureSort.create({
        data: {
          spaceId: show.id,
          albumIds: [],
          readIds: [],
          hint: 'Đủ cả ban nhạc',
          leftOut: { ...NOTHING_LEFT_OUT },
          portions: {
            create: {
              albumId: 'made-up-album',
              position: 0,
              pictures: files,
              letters: '2',
              takenById: members.lead.id,
            },
          },
        },
      });
      await prisma.hiddenPicture.create({
        data: { spaceId: show.id, driveId },
      });
      await prisma.backstagePicture.create({
        data: {
          id: randomUUID(),
          fileId: 'made-up-file',
          spaceId: show.id,
          memberId: members.linh.id,
          note: 'made-up-note',
          width: 36,
          height: 64,
          bytes: 1,
          takenAt: new Date(),
          isKept: true,
        },
      });
      const lookups = [
        call('get_show'),
        call('check_show'),
        call('list_rehearsals'),
        call('search_songs', { query: 'anh' }),
        call('find_times', { minutes: 60 }),
        call('get_my_schedule'),
      ];
      for (const who of ['lead', 'admin'] as const) {
        script = [...lookups];
        await ask(who, 'Where are the photos of the show?');
      }
      expect(fake.requests).toHaveLength(12);
      const sent = fake.requests.map((r) => r.raw).join();
      expect(sent).toContain('Acoustic Night');
      expect(sent).not.toMatch(
        /made-up|Tên của|Đủ cả|album|drive|picture|sorting|backstage/i,
      );
    });

    it('never gets what somebody brings to a show', async () => {
      await prisma.gearItem.create({
        data: {
          spaceId: show.id,
          name: 'Made-up amp',
          key: 'made up amp',
          note: 'Ghi chú của đồ',
          isAdded: true,
          bringers: {
            create: {
              memberId: members.linh.id,
              answer: 'no',
              setByName: 'Made-up helper',
            },
          },
        },
      });
      await prisma.space.update({
        where: { id: show.id },
        data: { gearBy: new Date(), gearByFor: 'made-up-day' },
      });
      for (const who of ['lead', 'admin', 'linh'] as const) {
        script = [
          call('get_show'),
          call('check_show'),
          call('list_rehearsals'),
          call('get_my_schedule'),
        ];
        await ask(who, 'What is to be done for the show?');
      }
      const sent = fake.requests.map((r) => r.raw).join();
      expect(sent).toContain('Acoustic Night');
      expect(sent).not.toMatch(/made-up|Ghi chú của|gear/i);
    });

    it('never gets who asks to join, or how many, also for a club admin', async () => {
      const asker = await prisma.user.create({
        data: { email: 'asker@lossify.local', name: 'Vũ Trà Mi' },
      });
      await prisma.workspace.update({
        where: { id: club.id },
        data: {
          askCode: 'ask-link-of-the-club',
          askOpen: true,
          joinRequests: {
            create: {
              userId: asker.id,
              capabilities: ['Theremin'],
              note: 'waits-in-line',
            },
          },
        },
      });
      script = [
        call('get_show'),
        call('check_show'),
        call('find_times', { minutes: 60 }),
        call('list_rehearsals'),
        call('get_my_schedule'),
      ];
      await ask('admin', 'Who wants to join the club?');
      await prisma.user.delete({ where: { id: asker.id } });
      const sent = fake.requests.map((r) => r.raw).join();
      expect(fake.requests).toHaveLength(6);
      expect(sent).not.toMatch(
        /Trà|asker|Theremin|waits-in-line|ask-link|joinRequest|"requests"/,
      );
    });
  });

  it('still checks and plans for whoever runs a show that is over, without the free time of its people', async () => {
    const eventAt = new Date(Date.now() - 2 * DAY);
    await prisma.space.update({ where: { id: show.id }, data: { eventAt } });
    // Linh is needed at the same time in a show that the lead cannot open.
    const hidden = await createShow(prisma, club.id, {
      members: [members.linh.id],
    });
    const date = addDaysYmd(todayYmd(TZ), 3);
    await prisma.rehearsal.create({
      data: {
        spaceId: hidden.id,
        startsAt: zonedToInstant(date, '19:00', TZ),
        endsAt: zonedToInstant(date, '21:00', TZ),
        location: 'Phòng B',
        fullCast: true,
        songIds: [],
      },
    });
    const everything = async (who: Who) => {
      const rehearsal = {
        date,
        start: '19:00',
        minutes: 90,
        location: 'Phòng CLB',
        whole_cast: true,
      };
      script = [
        {
          tools: [
            { name: 'check_show' },
            { name: 'find_times', input: { minutes: 90 } },
            { name: 'propose_rehearsal', input: rehearsal },
          ],
        },
      ];
      const { proposals } = await ask(who, 'Plan it');
      const [check, times] = toolResults(
        fake.requests.at(-1)?.body.messages ?? [],
      );
      return { check, times, warnings: proposals[0].warnings };
    };

    const lead = await everything('lead');
    expect(lead.check).toMatchObject({ isError: false });
    expect(lead.check.result).toHaveProperty('songsInLineup', 2);
    expect(lead.check.result).not.toHaveProperty('peopleWithoutFreeTime');
    expect(lead.times.result).toEqual({
      error:
        'This show is over. Only a club admin can still see when its people are free.',
    });
    expect(lead.warnings).toEqual(['This rehearsal is after the show.']);

    const admin = await everything('admin');
    expect(admin.check.result).toHaveProperty('peopleWithoutFreeTime');
    expect(admin.times).toMatchObject({ isError: false });
    expect(admin.warnings).toHaveLength(3);
    expect(admin.warnings[1]).toBe(
      'Nguyễn Khánh Linh is also needed at another rehearsal at this time.',
    );
  });

  describe('language', () => {
    const contextOf = (request: FakeRequest) =>
      (request.body.messages.at(-1)?.content as { text: string }[])[0].text;
    const account = (language: string | null) =>
      prisma.user.update({
        where: { id: members.lead.userId as string },
        data: { language },
      });
    afterEach(() => account(null));

    it('tells the model which one the app is in: the screen, else the account, else Vietnamese', async () => {
      const told = async (language?: 'vi' | 'en') => {
        await ask('lead', 'Tàu Lượn', { language });
        return /The app is in (\w+)\./.exec(
          contextOf(fake.requests.at(-1)!),
        )?.[1];
      };
      expect(await told()).toBe('Vietnamese');
      expect(await told('en')).toBe('English');
      await account('en');
      expect(await told()).toBe('English');
      expect(await told('vi')).toBe('Vietnamese');
    });

    it('writes the cards for the person in it, and keeps talking English to the model', async () => {
      await prisma.songTake.create({
        data: { songId: songs.demo, memberId: members.linh.id, tone: 'F' },
      });
      const cards: AiProposalDto[] = [];
      const card = async (
        name: AiToolName,
        input: (codes: { song: (title: string) => string }) => object,
      ) => {
        script = [call('get_show'), callWithShow(name, input)];
        cards.push(
          ...(await ask('lead', 'Làm giúp', { language: 'vi' })).proposals,
        );
        expect(lastResult().result.note).toMatch(/^The person sees it/);
      };
      await card('propose_song', () => ({ title: 'Lần Cuối', artist: 'Vũ.' }));
      await card('propose_move', ({ song }) => ({
        song: song('Tàu Lượn'),
        section: 'demo',
      }));
      await card('propose_move', ({ song }) => ({
        song: song('Lần Cuối'),
        section: 'Mixing',
      }));
      await card('propose_part', ({ song }) => ({
        song: song('Em Dạo Này'),
        part: 'vocals',
        add: ['P2'],
      }));
      await card('propose_key', ({ song }) => ({
        song: song('Lần Cuối'),
        key: 'A',
        key_change: 'B',
      }));
      const date = addDaysYmd(todayYmd(TZ), 3);
      await card('propose_rehearsal', () => ({
        date,
        start: '19:00',
        minutes: 90,
        location: 'Phòng CLB',
        whole_cast: true,
      }));

      const { linh, lead, viet } = PEOPLE;
      expect(
        cards.map(({ title, changes, warnings }) => ({
          title: title.replaceAll('\u00a0', ' '),
          changes: changes.map((c) =>
            [c.label, c.before, c.after].join(' | ').replaceAll('\u00a0', ' '),
          ),
          warnings,
        })),
      ).toEqual([
        {
          title: 'Thêm “Lần Cuối” vào Đề xuất',
          changes: ['Bài |  | Lần Cuối · Vũ.'],
          warnings: ['Chương trình đã có “Lần Cuối” của Ngọt.'],
        },
        {
          title: 'Thêm “Tàu Lượn” vào setlist',
          changes: ['Thứ tự | Đề xuất | Demo, bài 2'],
          warnings: [],
        },
        {
          title: 'Chuyển “Lần Cuối” thành bài thứ 2',
          changes: ['Thứ tự | Demo, bài 1 | Mixing, bài 2'],
          warnings: [],
        },
        {
          title: 'Phân công Vocals bài “Em Dạo Này”',
          changes: [`Vocals | Chưa có người | ${linh.name}`],
          warnings: [
            `${linh.name} chưa cho biết có thể nhận Vocals hay không.`,
          ],
        },
        {
          title: 'Đổi tông bài “Lần Cuối”',
          changes: ['Tông | G | A', 'Tông sau khi chuyển |  | B'],
          warnings: [`Tông hợp giọng ${linh.name} là F.`],
        },
        {
          title: expect.stringMatching(
            /^Xếp lịch tập (thứ (Hai|Ba|Tư|Năm|Sáu|Bảy)|Chủ nhật) \d+\/\d+, 19:00$/,
          ) as string,
          changes: [
            expect.stringMatching(
              /^Thời gian \| {2}\| (T[2-7]|CN) \d+\/\d+, 19:00–20:30$/,
            ) as string,
            'Địa điểm |  | Phòng CLB',
            'Người tập |  | Cả 3 người trong chương trình',
          ],
          warnings: [
            `${lead.name}, ${linh.name} và ${viet.name} chưa báo rảnh trọn buổi này.`,
          ],
        },
      ]);
    });
  });

  describe('suggestions', () => {
    const apply = (who: Who, id: string) =>
      as(who).post(url(`/proposals/${id}/apply`));

    async function suggest(
      who: Who,
      name: AiToolName,
      input: (codes: { song: (title: string) => string }) => object,
    ): Promise<AiProposalDto> {
      script = [call('get_show'), callWithShow(name, input)];
      const { proposals } = await ask(who, 'Change it');
      if (!proposals[0]) throw new Error(JSON.stringify(lastResult()));
      return proposals[0];
    }

    it('adds a song only after the person applies it, once', async () => {
      const proposal = await suggest('linh', 'propose_song', () => ({
        title: 'Nàng Thơ',
        artist: 'Hoàng Dũng',
      }));
      expect(proposal).toMatchObject({
        kind: 'song',
        spaceId: show.id,
        title: 'Add “Nàng Thơ” to Ideas',
        changes: [{ before: null, after: 'Nàng Thơ · Hoàng Dũng' }],
        status: 'pending',
      });
      const added = { spaceId: show.id, title: 'Nàng Thơ' };
      expect(await prisma.spaceSong.count({ where: added })).toBe(0);

      expect((await apply('lead', proposal.id)).status).toBe(404);
      const both = await Promise.all([
        apply('linh', proposal.id),
        apply('linh', proposal.id),
      ]);
      expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
      const won = both.find((r) => r.status === 200)?.body as AiProposalDto;
      expect(won).toMatchObject({ status: 'applied', spaceId: show.id });
      expect(await prisma.spaceSong.count({ where: added })).toBe(1);

      const stored = (await as('linh').get(url('/conversation')))
        .body as AiConversationDto;
      expect(stored.messages[1].proposals).toMatchObject([
        { id: proposal.id, status: 'applied' },
      ]);
      const run = await prisma.aiRun.findFirstOrThrow();
      expect(run.proposals).toEqual([
        { kind: 'song', spaceId: show.id, status: 'applied' },
      ]);
    });

    it('takes the tempo along from an earlier show, and has no way to make one up', async () => {
      const earlier = await createShow(prisma, club.id, {
        name: 'Autumn Show',
        members: [members.linh.id],
      });
      await prisma.spaceSong.create({
        data: {
          spaceId: earlier.id,
          title: 'Lạ Lùng',
          artist: 'Vũ.',
          dedupeKey: songDedupeKey('Lạ Lùng', 'Vũ.'),
          tone: 'C',
          tempo: 72,
          meter: '3/4',
          parts: [],
        },
      });
      script = [
        call('search_songs', { query: 'la lung' }),
        callWithShow('propose_song', ({ song }) => ({
          title: 'Lạ Lùng',
          copy_from: song('Lạ Lùng'),
        })),
      ];
      const { proposals } = await ask('linh', 'Add Lạ Lùng like last time');
      expect(
        toolResults(fake.requests[1].body.messages)[0].result,
      ).toMatchObject({
        songs: [{ key: 'C', tempo: 72, timeSignature: '3/4' }],
      });
      expect(proposals[0].changes).toEqual([
        { label: 'Song', before: null, after: 'Lạ Lùng · Vũ.' },
        { label: 'Key', before: null, after: 'C' },
        { label: 'Tempo', before: null, after: '72 BPM, 3/4' },
      ]);
      expect((await apply('linh', proposals[0].id)).status).toBe(200);
      const added = await prisma.spaceSong.findFirstOrThrow({
        where: { spaceId: show.id, title: 'Lạ Lùng' },
      });
      expect(added).toMatchObject({ tone: 'C', tempo: 72, meter: '3/4' });

      script = [call('propose_song', { title: 'Nàng Thơ', tempo: 120 })];
      await ask('linh', 'Add Nàng Thơ at 120');
      expect(lastResult().isError).toBe(true);
      expect(await prisma.aiProposal.count()).toBe(1);
    });

    it('moves, casts, changes a key and plans a rehearsal', async () => {
      const move = await suggest('lead', 'propose_move', ({ song }) => ({
        song: song('Tàu Lượn'),
        section: 'demo',
        position: 1,
      }));
      expect(move.changes).toEqual([
        { label: 'Place', before: 'Ideas', after: 'Demo, number 1' },
      ]);
      expect((await apply('lead', move.id)).status).toBe(200);
      const { lineup } = await prisma.space.findUniqueOrThrow({
        where: { id: show.id },
      });
      expect((lineup as { songIds: string[] }[])[0].songIds).toEqual([
        songs.idea,
        songs.demo,
      ]);

      // Codes belong to one chat: P1 is the person writing, P2 whoever came next.
      const part = await suggest('lead', 'propose_part', ({ song }) => ({
        song: song('Em Dạo Này'),
        part: 'vocals',
        add: ['P2'],
      }));
      expect(part).toMatchObject({
        title: 'Change Vocals in “Em Dạo Này”',
        changes: [
          { label: 'Vocals', before: 'Nobody', after: PEOPLE.linh.name },
        ],
        warnings: [`${PEOPLE.linh.name} hasn't said they can do Vocals.`],
      });
      expect((await apply('lead', part.id)).status).toBe(200);

      const key = await suggest('lead', 'propose_key', ({ song }) => ({
        song: song('Em Dạo Này'),
        key: 'Am',
      }));
      expect(key.changes).toEqual([
        { label: 'Key', before: null, after: 'Am' },
      ]);
      expect((await apply('lead', key.id)).status).toBe(200);
      const mix = await prisma.spaceSong.findUniqueOrThrow({
        where: { id: songs.mix },
      });
      expect(mix).toMatchObject({
        tone: 'Am',
        tempo: 92,
        meter: '6/8',
        recordingUrl: RECORDING,
        notes: NOTE,
        cover: null,
        parts: [{ name: 'Vocals', memberIds: [members.linh.id] }],
      });

      const date = addDaysYmd(todayYmd(TZ), 3);
      const plan = await suggest('lead', 'propose_rehearsal', ({ song }) => ({
        date,
        start: '19:00',
        minutes: 90,
        location: 'Phòng CLB',
        songs: [song('Lần Cuối')],
      }));
      expect(plan.changes.map((c) => c.after)).toEqual([
        expect.stringMatching(/19:00–20:30$/),
        'Phòng CLB',
        'Lần Cuối',
        '2 people',
      ]);
      expect(plan.warnings).toEqual([
        `${PEOPLE.linh.name} and ${PEOPLE.viet.name} haven't marked this whole time as free.`,
      ]);
      expect((await apply('lead', plan.id)).status).toBe(200);
      expect(await prisma.rehearsal.findFirstOrThrow()).toMatchObject({
        startsAt: zonedToInstant(date, '19:00', TZ),
        location: 'Phòng CLB',
        songIds: [songs.demo],
      });
    });

    it('never takes a title for a person', async () => {
      // P1 is the person writing and P2 the next one: Linh.
      const title = 'Liên Khúc P2';
      await prisma.spaceSong.update({
        where: { id: songs.demo },
        data: { title, dedupeKey: songDedupeKey(title, 'Ngọt') },
      });
      script = [
        call('get_show'),
        (request) => {
          const text = JSON.stringify(toolResults(request.body.messages));
          expect(text).toContain('"person":"P2"');
          const sent = /"title":"(Liên Khúc[^"]*)"/.exec(text)?.[1];
          return { text: `Your first song is ${sent}, with P2.` };
        },
      ];
      const { text } = await ask('lead', 'What is my first song?');
      expect(text).toBe(
        `Your first song is Liên Khúc P2, with ${PEOPLE.linh.name}.`,
      );

      script = [
        call('get_show'),
        (request) => {
          const { content } = request.body.messages[0];
          const [, typed] = content as { text: string }[];
          const wanted = /add (.+)/.exec(typed.text)?.[1];
          return call('propose_song', { title: wanted });
        },
      ];
      const { proposals } = await ask('lead', 'Please add Mashup Mùa Hè P2');
      expect(proposals[0].title).toBe('Add “Mashup Mùa Hè P2” to Ideas');
      expect((await apply('lead', proposals[0].id)).status).toBe(200);
      const saved = { spaceId: show.id, title: 'Mashup Mùa Hè P2' };
      expect(await prisma.spaceSong.count({ where: saved })).toBe(1);
    });

    it('does not prepare a part that could never be saved', async () => {
      const crowd = await Promise.all(
        Array.from({ length: LIMITS.membersPerPart }, async (_, i) => {
          const email = `crowd${i}@lossify.local`;
          return (await addPerson(prisma, club.id, { email })).member.id;
        }),
      );
      const partsOf = (count: number, memberIds: string[]) =>
        prisma.spaceSong.update({
          where: { id: songs.mix },
          data: {
            parts: Array.from({ length: count }, (_, i) => ({
              id: randomUUID(),
              name: i === 0 ? 'Vocals' : `Extra ${i}`,
              memberIds: i === 0 ? memberIds : [],
            })),
          },
        });
      const cast = (part: string) =>
        callWithShow('propose_part', ({ song }) => ({
          song: song('Em Dạo Này'),
          part,
          add: ['P2'],
        }));

      await partsOf(1, crowd);
      script = [call('get_show'), cast('Vocals')];
      expect((await ask('lead', 'Add Khánh Linh')).proposals).toEqual([]);
      expect(lastResult().result).toEqual({
        error: 'A part can have at most 10 people. This would make it 11.',
      });

      await partsOf(LIMITS.partsPerSong, []);
      script = [call('get_show'), cast('Bass')];
      expect((await ask('lead', 'Add Khánh Linh')).proposals).toEqual([]);
      expect(lastResult().result).toEqual({
        error: 'A song can have at most 12 parts, and this one has them all.',
      });
      await prisma.member.deleteMany({ where: { id: { in: crowd } } });
    });

    it('warns only about people who cannot play the part', async () => {
      const lists = (capabilities: string[]) =>
        prisma.member.update({
          where: { id: members.linh.id },
          data: { capabilities },
        });
      const warnings = async () =>
        (
          await suggest('lead', 'propose_part', ({ song }) => ({
            song: song('Em Dạo Này'),
            part: 'Backing vocals',
            add: ['P2'],
          }))
        ).warnings;
      await lists(['Vocals']);
      expect(await warnings()).toEqual([]);
      await lists(['Bass']);
      expect(await warnings()).toEqual([
        `${PEOPLE.linh.name} hasn't said they can do Backing vocals.`,
      ]);
      await lists([]);
    });

    it('says why when the show is full', async () => {
      const proposal = await suggest('linh', 'propose_song', () => ({
        title: 'Nàng Thơ',
      }));
      await prisma.spaceSong.createMany({
        data: Array.from({ length: LIMITS.songsPerShow - 3 }, (_, i) => ({
          spaceId: show.id,
          title: `Song ${i}`,
          artist: '',
          dedupeKey: songDedupeKey(`Song ${i}`, ''),
          parts: [],
        })),
      });
      const res = await apply('linh', proposal.id);
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        code: 'ai/proposal-closed',
        reason: 'song/max',
        values: { max: LIMITS.songsPerShow },
      });
    });

    it('does not prepare what the person may not do', async () => {
      script = [
        call('get_show'),
        callWithShow('propose_move', ({ song }) => ({
          song: song('Lần Cuối'),
          section: 'Mixing',
        })),
      ];
      const { proposals } = await ask('linh', 'Move it');
      expect(proposals).toEqual([]);
      expect(lastResult()).toMatchObject({
        isError: true,
        result: {
          error: 'Only show admins and club admins can change this.',
        },
      });
    });

    const toMixing = ({ song }: { song: (title: string) => string }) => ({
      song: song('Lần Cuối'),
      section: 'Mixing',
      position: 1,
    });

    it('is closed after 15 minutes', async () => {
      const proposal = await suggest('lead', 'propose_move', toMixing);
      await prisma.aiProposal.updateMany({ data: { expiresAt: new Date(0) } });
      const res = await apply('lead', proposal.id);
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        code: 'ai/proposal-closed',
        reason: 'ai/expired',
        values: { wait: AI_LIMITS.proposalMinutes },
      });
      const chat = (await as('lead').get(url('/conversation')))
        .body as AiConversationDto;
      expect(chat.messages[1].proposals[0].status).toBe('expired');
    });

    it('needs the permission at the moment of applying', async () => {
      const proposal = await suggest('lead', 'propose_move', toMixing);
      const role = (value: string) =>
        prisma.spaceMember.updateMany({
          where: { spaceId: show.id, memberId: members.lead.id },
          data: { role: value },
        });
      await role('member');
      expect((await apply('lead', proposal.id)).status).toBe(403);
      await role('admin');
      expect((await apply('lead', proposal.id)).status).toBe(200);
    });

    it('stays open when writing it fails', async () => {
      const proposal = await suggest('linh', 'propose_song', () => ({
        title: 'Nàng Thơ',
      }));
      const songsService = app.select(AiModule).get(SongsService);
      const broken = jest
        .spyOn(songsService, 'create')
        .mockRejectedValueOnce(new Error('disk full'));
      expect((await apply('linh', proposal.id)).status).toBe(500);
      const row = () =>
        prisma.aiProposal.findUniqueOrThrow({ where: { id: proposal.id } });
      expect((await row()).status).toBe('pending');
      broken.mockRestore();
      expect((await apply('linh', proposal.id)).status).toBe(200);
      expect((await row()).status).toBe('applied');
    });

    it('closes when the show changed meanwhile', async () => {
      const move = await suggest('lead', 'propose_move', toMixing);
      const key = await suggest('lead', 'propose_key', ({ song }) => ({
        song: song('Lần Cuối'),
        key: 'A',
      }));
      const song = await suggest('linh', 'propose_song', () => ({
        title: 'Nàng Thơ',
      }));
      const path = `/api/spaces/${show.id}`;
      const twin = { title: 'Nàng Thơ' };
      expect((await as('lead').post(`${path}/songs`, twin)).status).toBe(201);
      await prisma.spaceSong.update({
        where: { id: songs.demo },
        data: { version: { increment: 1 } },
      });
      const section = { name: 'New' };
      expect((await as('lead').post(`${path}/sections`, section)).status).toBe(
        201,
      );

      for (const [who, id, reason] of [
        ['lead', move.id, 'ai/show-changed'],
        ['lead', key.id, 'ai/show-changed'],
        ['linh', song.id, 'ai/song-exists'],
      ] as const) {
        const res = await apply(who, id);
        expect(res.status).toBe(409);
        expect(res.body).toMatchObject({ code: 'ai/proposal-closed', reason });
        const row = await prisma.aiProposal.findUniqueOrThrow({
          where: { id },
        });
        expect(row.status).toBe('discarded');
      }
      const unchanged = await prisma.spaceSong.findUniqueOrThrow({
        where: { id: songs.demo },
      });
      expect(unchanged.tone).toBe('G');
    });

    it('can be discarded', async () => {
      const proposal = await suggest('lead', 'propose_move', toMixing);
      const res = await as('lead').post(
        url(`/proposals/${proposal.id}/discard`),
      );
      expect(res.body).toMatchObject({ status: 'discarded' });
      expect((await apply('lead', proposal.id)).status).toBe(409);
    });
  });

  describe('what is kept', () => {
    it('lets a person take their chats and delete them', async () => {
      const { conversationId, messageId } = await ask('linh', 'Hỏi Tam Lê');
      const file = await as('linh').get(url('/history'));
      expect(file.headers['content-disposition']).toContain('attachment');
      expect((file.body as AiHistoryDto).chats).toMatchObject([
        { id: conversationId, messages: [{ text: 'Hỏi Tam Lê' }, {}] },
      ]);
      await as('linh').post(url('/reports'), {
        conversationId,
        messageId,
        reason: 'wrong',
        includeText: true,
      });

      expect((await as('linh').delete(url('/history'))).status).toBe(204);
      expect(await prisma.aiConversation.count()).toBe(0);
      const run = await prisma.aiRun.findFirstOrThrow();
      expect(run).toMatchObject({
        memberId: null,
        userId: members.linh.userId,
        reportText: null,
      });
      expect((await as('linh').get(url('/conversation'))).text).toBe('null');
    });

    it('shows reports to club admins, with the text only when the person agreed', async () => {
      const { conversationId, messageId } = await ask('linh', 'Hi');
      const report = { conversationId, messageId, reason: 'wrong' };
      const send = (who: Who, more = {}) =>
        as(who).post(url('/reports'), { ...report, ...more });
      const published = jest.spyOn(app.get(RealtimeHub), 'publish');
      expect((await send('lead')).status).toBe(404);
      expect(
        (await send('linh').set('X-Client-Id', 'tab-of-linh')).status,
      ).toBe(204);
      // An open page of an admin loads again. Nothing in the message says who reported it.
      expect(published.mock.calls).toEqual([
        [{ workspaceId: club.id, entity: 'workspace', action: 'updated' }],
      ]);
      published.mockRestore();
      const list = async () =>
        (await as('admin').get(url('/reports'))).body as AiReportDto[];
      expect(await list()).toMatchObject([{ reason: 'wrong', text: null }]);
      await send('linh', { includeText: true });
      expect(await list()).toMatchObject([{ reason: 'wrong', text: 'ok' }]);
      expect((await as('linh').get(url('/reports'))).status).toBe(403);
    });

    it('deletes old chats, old audit rows and open suggestions by itself', async () => {
      script = [call('propose_song', { title: 'Nàng Thơ' })];
      await ask('linh', 'Hi');
      const chats = app.get(AiChatsService);
      const counts = async () => [
        await prisma.aiConversation.count(),
        await prisma.aiProposal.count(),
        await prisma.aiRun.count(),
      ];
      const after = (days: number) => chats.purge(Date.now() + days * DAY);
      await after(0);
      expect(await counts()).toEqual([1, 1, 1]);
      await after(1);
      expect(await counts()).toEqual([1, 0, 1]);
      await after(AI_LIMITS.chatDays + 1);
      expect(await counts()).toEqual([0, 0, 1]);
      // The rest of the audit points at nobody once it is too old for the limits.
      const { userId } = members.linh;
      expect(await prisma.aiRun.count({ where: { userId } })).toBe(1);
      await after(36);
      expect(await prisma.aiRun.count({ where: { userId } })).toBe(0);
      expect(await counts()).toEqual([0, 0, 1]);
      await after(AI_LIMITS.auditDays + 1);
      expect(await counts()).toEqual([0, 0, 0]);
    });
  });

  async function until(done: () => boolean) {
    for (let i = 0; i < 100 && !done(); i++)
      await new Promise((next) => setTimeout(next, 20));
    expect(done()).toBe(true);
  }
});
