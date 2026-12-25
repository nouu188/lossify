import type { BetaMessageParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { AccessService, seesMembers } from '../../common/access.service';
import type { WorkspaceAccess } from '../../common/access.service';
import { CHAT_ENDED } from '../../common/ai-chats';
import { notFound } from '../../common/app-error';
import { asJson } from '../../common/json-columns';
import { memberName } from '../../common/mappers';
import type { RequestContext } from '../../common/request-context';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import { AI_CONSENT_VERSION, AI_LIMITS } from '../../contracts/ai';
import type {
  AiOutcome,
  AiRunEvent,
  AiToolUseDto,
  StartAiRunInput,
} from '../../contracts/ai';
import { SHOW_ADMIN_GRACE, WEEKDAYS, zonedParts } from '../../contracts/logic';
import { languageOf, textsFor } from '../../common/texts';
import { PrismaService } from '../../database/prisma.service';
import type { AiConversation } from '../../generated/prisma/client';
import { AiActiveRuns } from './ai-active-runs';
import { parseMessages } from './ai-chats.service';
import type { StoredMessage } from './ai-chats.service';
import { AI_CLIENT, describeError } from './ai-client';
import type { AiClient } from './ai-client';
import type { ToolRun } from './ai-lookup.service';
import { runLoop } from './ai-loop';
import type { LoopResult } from './ai-loop';
import { Codes, NameGuard } from './ai-names';
import { syncRunProposals } from './ai-proposals.service';
import { PROMPT_VERSION } from './ai-prompt';
import { AiSettingsService } from './ai-settings.service';
import { AiToolsService, isToolName } from './ai-tools.service';

/** Around 50,000 tokens. A longer chat starts over, which keeps every message affordable. */
const MAX_TRANSCRIPT_CHARS = 150_000;

export type Emit = (event: AiRunEvent) => void;

/** An answer that is about to be written: everything that can be refused was already checked. */
export interface PreparedRun {
  /** The person left or pressed Stop. */
  stop: () => void;
  /** Writes the answer, saves it and frees the person's slot. */
  execute: (emit: Emit) => Promise<void>;
}

/** For the model, which reads English. */
const LANGUAGE_IN_ENGLISH = { vi: 'Vietnamese', en: 'English' };

@Injectable()
export class AiRunsService {
  private readonly log = new Logger('Ai');

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly settings: AiSettingsService,
    private readonly activeRuns: AiActiveRuns,
    private readonly tools: AiToolsService,
    @Inject(ENV) private readonly env: Env,
    @Inject(AI_CLIENT) private readonly client: AiClient,
  ) {}

  async prepare(
    ctx: RequestContext,
    workspaceId: string,
    input: StartAiRunInput,
  ): Promise<PreparedRun> {
    const { userId } = ctx.viewer;
    const access = await this.access.workspace(userId, workspaceId);
    if (input.spaceId) {
      const { space } = await this.access.space(userId, input.spaceId);
      if (space.workspaceId !== workspaceId) throw notFound();
    }
    const slot = await this.activeRuns.take(userId);
    try {
      await this.settings.assertMayRun(access);
      const { chat, run } = await this.openChat(ctx, access, input);
      // Counts the message right away. "failed" stays if the server dies before the end.
      await this.prisma.aiRun.create({
        data: {
          workspaceId,
          memberId: access.member.id,
          userId,
          messageId: run.messageId,
          model: this.env.AI_MODEL,
          promptVersion: PROMPT_VERSION,
          consentVersion: AI_CONSENT_VERSION,
          requestIds: [],
          tools: [],
          proposals: [],
          outcome: 'failed',
        },
      });
      return {
        stop: () => slot.abort.abort(),
        execute: async (emit) => {
          let outcome: AiOutcome = 'failed';
          try {
            emit({
              type: 'started',
              conversationId: chat.id,
              messageId: run.messageId,
            });
            run.onProposal = (proposal) => emit({ type: 'proposal', proposal });
            outcome = await this.answer(
              run,
              chat,
              input.message,
              slot.abort,
              emit,
            );
          } catch (error) {
            this.log.error(`Run failed: ${describeError(error)}`);
          } finally {
            slot.release();
          }
          emit({
            type: 'done',
            outcome,
            messagesLeftToday: await this.settings.messagesLeft(access),
          });
        },
      };
    } catch (error) {
      slot.release();
      throw error;
    }
  }

  private async answer(
    run: ToolRun,
    chat: AiConversation,
    typed: string,
    stop: AbortController,
    emit: Emit,
  ): Promise<AiOutcome> {
    const before = chat.transcript as unknown as BetaMessageParam[];
    const transcript = [...before, this.question(run, before, typed)];
    const askedAt = new Date();
    const used: AiToolUseDto[] = [];
    const names = run.names.streamNames();
    let text = '';
    let answered = false;
    const say = (delta: string) => {
      if (delta === '') return;
      text += delta;
      answered ||= delta.trim() !== '';
      emit({ type: 'text', delta });
    };

    const result = await runLoop({
      client: this.client as NonNullable<AiClient>,
      model: this.env.AI_MODEL,
      userHash: createHash('sha256').update(run.member.id).digest('hex'),
      transcript,
      signal: AbortSignal.any([
        stop.signal,
        AbortSignal.timeout(AI_LIMITS.runSeconds * 1000),
      ]),
      onText: (delta) => say(names.push(delta)),
      runTool: async (call) => {
        // The sentence before a tool is complete, and it is not the answer yet.
        say(names.end());
        answered = false;
        if (!(await this.mayGoOn(run))) {
          stop.abort();
          return { content: 'Not run: the answer was stopped.', isError: true };
        }
        if (!isToolName(call.name))
          return { content: 'There is no such tool.', isError: true };
        const tool = { id: call.id, name: call.name };
        emit({ type: 'tool', tool: { ...tool, state: 'running' } });
        const answer = await this.tools.run(call.name, call.input, run);
        const state = answer.isError ? 'failed' : 'done';
        used.push({ ...tool, state });
        emit({ type: 'tool', tool: { ...tool, state } });
        return answer;
      },
    });
    say(names.end());
    if (result.error)
      this.log.warn(`Model request failed: ${describeError(result.error)}`);

    const empty = !answered && run.proposals.length === 0;
    if (result.outcome === 'complete' && empty) result.outcome = 'failed';
    const refused = result.outcome === 'refused';
    const messages: StoredMessage[] = [
      ...parseMessages(chat.messages),
      {
        id: randomUUID(),
        role: 'user',
        text: typed,
        tools: [],
        outcome: null,
        createdAt: askedAt.toISOString(),
      },
      {
        id: run.messageId,
        role: 'assistant',
        text: refused ? '' : text,
        tools: used,
        outcome: result.outcome,
        createdAt: new Date().toISOString(),
      },
    ];
    await this.save(run, result, used, {
      // A refused question would get every later one refused too, so the chat goes on without it.
      transcript: asJson(refused ? before : transcript),
      messages: asJson(messages),
      people: asJson(run.codes),
      ...(result.resumable ? {} : { promptVersion: CHAT_ENDED }),
    });
    return result.outcome;
  }

  /**
   * An answer takes up to 90 seconds, and meanwhile an admin can switch the AI off, change the person's
   * role or remove them, and the person can sign out on all devices. What cannot be confirmed is not allowed.
   */
  private async mayGoOn(run: ToolRun): Promise<boolean> {
    const now = await this.access
      .workspace(run.ctx.viewer.userId, run.workspace.id)
      .catch(() => null);
    if (!now?.workspace.aiEnabled || !now.workspace.aiAllowed) return false;
    // Another member id: they left and joined again, without agreeing again.
    if (now.member.id !== run.member.id) return false;
    const { sessionId } = run.ctx.viewer;
    const [signedIn, chat] = await Promise.all([
      this.prisma.session.count({ where: { id: sessionId } }),
      // Ended by endAiChats(): what was read for this answer may be more than they may see now.
      this.prisma.aiConversation.count({
        where: { id: run.conversationId, promptVersion: PROMPT_VERSION },
      }),
    ]);
    if (!signedIn || !chat) return false;
    Object.assign(run, now);
    return true;
  }

  private async save(
    run: ToolRun,
    result: LoopResult,
    used: AiToolUseDto[],
    chat: object,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // updateMany: the person may have left the club meanwhile.
      await tx.aiConversation.updateMany({
        where: { id: run.conversationId },
        data: chat,
      });
      await tx.aiRun.updateMany({
        where: { messageId: run.messageId },
        data: {
          model: result.model,
          requestIds: result.requestIds,
          tools: used.map((t) => t.name),
          inputTokens: result.inputTokens,
          cachedTokens: result.cachedTokens,
          outputTokens: result.outputTokens,
          outcome: result.outcome,
        },
      });
      await syncRunProposals(tx, run.messageId);
    });
  }

  /** The chat to go on with, or a new one, and what the tools need to know about it. */
  private async openChat(
    ctx: RequestContext,
    access: WorkspaceAccess,
    input: StartAiRunInput,
  ): Promise<{ chat: AiConversation; run: ToolRun }> {
    const me = access.member.id;
    const seesAll = await seesMembers(this.prisma, access.member);
    const members = await this.prisma.member.findMany({
      where: { workspaceId: access.workspace.id },
      include: {
        user: true,
        // One show that both are in is enough.
        spaces: {
          where: { space: { members: { some: { memberId: me } } } },
          select: { spaceId: true },
          take: 1,
        },
      },
    });
    const excluded = new Set(
      members.filter((m) => m.user?.aiExcluded).map((m) => m.id),
    );
    const last = input.conversationId
      ? await this.prisma.aiConversation.findFirst({
          where: { id: input.conversationId, memberId: access.member.id },
        })
      : null;
    const chat =
      last &&
      this.canGoOn(last, excluded) &&
      !(await this.lostShowSince(last, access.member))
        ? last
        : await this.prisma.aiConversation.create({
            data: {
              memberId: access.member.id,
              model: this.env.AI_MODEL,
              promptVersion: PROMPT_VERSION,
              transcript: [],
              messages: [],
              people: {},
            },
          });
    const codes = new Codes({ ...(chat.people as Record<string, string>) });
    const account = await this.prisma.user.findUniqueOrThrow({
      where: { id: ctx.viewer.userId },
      select: { language: true },
    });
    const language = input.language ?? languageOf(account.language);
    const names = new NameGuard(
      members.map((m) => ({
        id: m.id,
        name: memberName(m),
        email: access.isAdmin || m.id === me ? m.email : null,
        excluded: excluded.has(m.id),
        known: seesAll || m.id === me || m.spaces.length > 0,
      })),
      codes,
      textsFor(language).someone,
    );
    return {
      chat,
      run: {
        ctx,
        workspace: access.workspace,
        member: access.member,
        isAdmin: access.isAdmin,
        codes,
        names,
        pageSpaceId: input.spaceId ?? null,
        language,
        conversationId: chat.id,
        messageId: randomUUID(),
        proposals: [],
        onProposal: () => {},
      },
    };
  }

  /**
   * Going on means sending the whole chat again, unchanged. That is not possible with another model or
   * prompt, and not allowed once somebody in it asked to be left out, or the person who asks has lost a right
   * (endAiChats takes the prompt version away).
   */
  private canGoOn(chat: AiConversation, excluded: Set<string>): boolean {
    const mentioned = Object.values(chat.people as Record<string, string>);
    const asked = parseMessages(chat.messages).filter((m) => m.role === 'user');
    return (
      chat.model === this.env.AI_MODEL &&
      chat.promptVersion === PROMPT_VERSION &&
      asked.length < AI_LIMITS.turnsPerConversation &&
      JSON.stringify(chat.transcript).length < MAX_TRANSCRIPT_CHARS &&
      !mentioned.some((id) => excluded.has(id))
    );
  }

  /** A show that the person runs has become too old for some of its admins' rights since the last answer. */
  private async lostShowSince(
    { updatedAt }: AiConversation,
    { id, role }: WorkspaceAccess['member'],
  ): Promise<boolean> {
    if (role === 'admin') return false;
    const eventAt = {
      gt: new Date(updatedAt.getTime() - SHOW_ADMIN_GRACE),
      lte: new Date(Date.now() - SHOW_ADMIN_GRACE),
    };
    const lost = await this.prisma.spaceMember.count({
      where: { memberId: id, role: 'admin', space: { eventAt } },
    });
    return lost > 0;
  }

  /** The person's message without names, after what the app knows when that is new or has changed. */
  private question(
    run: ToolRun,
    before: BetaMessageParam[],
    typed: string,
  ): BetaMessageParam {
    const tz = run.workspace.timezone;
    const now = zonedParts(Date.now(), tz);
    const role = run.isAdmin ? 'a club admin' : 'a club member';
    const who = run.names.isExcluded(run.member.id)
      ? `${role} whose own data is not shared with you`
      : `${run.names.label(run.member.id)}, ${role}`;
    const page = run.pageSpaceId
      ? `Show ${run.codes.of('show', run.pageSpaceId)} is on their screen.`
      : 'No show is on their screen.';
    const context = `[From the app: today is ${WEEKDAYS[now.weekday]} ${now.ymd} in the club's time zone, ${tz}. You are talking to ${who}. ${page} The app is in ${LANGUAGE_IN_ENGLISH[run.language]}.]`;
    const message = { type: 'text' as const, text: run.names.hideNames(typed) };
    return {
      role: 'user',
      content:
        context === lastContext(before)
          ? [message]
          : [{ type: 'text', text: context }, message],
    };
  }
}

/** Only questions with a context have two text blocks. */
function lastContext(transcript: BetaMessageParam[]): string | undefined {
  return transcript
    .flatMap(({ role, content }) => {
      if (role !== 'user' || typeof content === 'string') return [];
      const [context, message] = content;
      return context.type === 'text' && message?.type === 'text'
        ? [context.text]
        : [];
    })
    .at(-1);
}
