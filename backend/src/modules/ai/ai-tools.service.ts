import { Injectable, Logger } from '@nestjs/common';
import { AppError, englishOf } from '../../common/app-error';
import type { AiToolName } from '../../contracts/ai';
import { describeError } from './ai-client';
import { ToolError } from './ai-lookup.service';
import type { ToolRun } from './ai-lookup.service';
import type { NameGuard } from './ai-names';
import { TOOL_INPUTS } from './ai-prompt';
import type { ToolInput } from './ai-prompt';
import { AiProposeToolsService } from './ai-propose-tools.service';
import { AiReadToolsService } from './ai-read-tools.service';

/** Around 13,000 tokens: enough for a show with everything it can have in one result. */
const MAX_RESULT_CHARS = 40_000;

type Handlers = {
  [N in AiToolName]: (run: ToolRun, input: ToolInput<N>) => Promise<object>;
};

export const isToolName = (name: string): name is AiToolName =>
  Object.hasOwn(TOOL_INPUTS, name);

/** Runs one tool call of the model. Everything that comes back is safe to send: JSON, codes, no names. */
@Injectable()
export class AiToolsService {
  private readonly log = new Logger('Ai');
  private readonly handlers: Handlers;

  constructor(read: AiReadToolsService, propose: AiProposeToolsService) {
    this.handlers = {
      get_show: (run, input) => read.getShow(run, input),
      get_my_schedule: (run) => read.getMySchedule(run),
      list_rehearsals: (run, input) => read.listRehearsals(run, input),
      find_times: (run, input) => read.findTimes(run, input),
      check_show: (run, input) => read.checkShow(run, input),
      search_songs: (run, input) => read.searchSongs(run, input),
      propose_song: (run, input) => propose.song(run, input),
      propose_move: (run, input) => propose.move(run, input),
      propose_part: (run, input) => propose.part(run, input),
      propose_key: (run, input) => propose.key(run, input),
      propose_rehearsal: (run, input) => propose.rehearsal(run, input),
    };
  }

  async run(
    name: AiToolName,
    input: unknown,
    run: ToolRun,
  ): Promise<{ content: string; isError: boolean }> {
    // The API streams tool input unchecked, and may have cut it short.
    const parsed = TOOL_INPUTS[name].safeParse(input);
    if (!parsed.success) {
      const problems = parsed.error.issues.map((i) =>
        [i.path.join('.'), englishOf(i.message)].filter(Boolean).join(': '),
      );
      return failed(run, `Invalid input. ${problems.join('; ')}`);
    }
    try {
      const handler = this.handlers[name];
      const result = await handler(run, parsed.data as never);
      const content = toContent(run.names, result);
      return content.length <= MAX_RESULT_CHARS
        ? { content, isError: false }
        : failed(run, 'That is too much to read at once.');
    } catch (error) {
      return failed(run, this.reason(name, error));
    }
  }

  /** Errors of the services are written for the person and can hold names, so only their kind is passed on. */
  private reason(name: AiToolName, error: unknown): string {
    if (error instanceof ToolError) return error.message;
    if (error instanceof AppError && error.status === 403)
      return 'Only show admins and club admins can do this.';
    if (error instanceof AppError && error.status === 404)
      return 'It is gone, or the person cannot see it.';
    this.log.error(`Tool ${name} failed: ${describeError(error)}`);
    return 'This did not work.';
  }
}

const failed = (run: ToolRun, error: string) => ({
  content: toContent(run.names, { error }),
  isError: true,
});

/** The one place where club data leaves for the model: whole names, emails and links are taken out of all text. */
function toContent(names: NameGuard, result: object): string {
  return JSON.stringify(result, (_key, value: unknown) =>
    typeof value === 'string' ? names.hideFullNames(value) : value,
  );
}
