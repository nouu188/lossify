import type { Response } from 'express';
import { EventEmitter } from 'node:events';
import type { RequestContext } from '../../common/request-context';
import { AiController } from './ai.controller';
import type { PreparedRun } from './ai-runs.service';

class FakeResponse extends EventEmitter {
  destroyed = false;
  written: string[] = [];
  status = () => this;
  set = () => this;
  flushHeaders = () => {};
  write = (text: string) => this.written.push(text);
  end = jest.fn();
}

/** Only the connection: what an answer says is tested end to end. */
describe('AiController.run', () => {
  const res = () => new FakeResponse();
  const run = (answer: PreparedRun, to: FakeResponse) => {
    const runs = { prepare: () => Promise.resolve(answer) };
    const [settings, chats, proposals] = [{}, {}, {}] as never[];
    return new AiController(settings, runs as never, chats, proposals).run(
      'club',
      {} as RequestContext,
      { message: 'Hi' },
      to as unknown as Response,
    );
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('keeps a silent connection open, and stops when the answer ends', async () => {
    const to = res();
    let finish = () => {};
    const execute = () => new Promise<void>((done) => (finish = done));
    const running = run({ stop: () => {}, execute }, to);
    await jest.advanceTimersByTimeAsync(31_000);
    expect(to.written).toEqual([': ping\n\n', ': ping\n\n']);
    finish();
    await running;
    expect(to.end).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('cleans up when the answer breaks', async () => {
    const to = res();
    const execute = () => Promise.reject(new Error('database gone'));
    await expect(run({ stop: () => {}, execute }, to)).rejects.toThrow();
    expect(to.end).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('stops an answer when the person left, also before it began', async () => {
    const stop = jest.fn();
    const execute = () => Promise.resolve();
    const open = res();
    await run({ stop, execute }, open);
    expect(stop).not.toHaveBeenCalled();
    open.emit('close');
    expect(stop).toHaveBeenCalledTimes(1);

    const gone = res();
    gone.destroyed = true;
    await run({ stop, execute }, gone);
    expect(stop).toHaveBeenCalledTimes(2);
  });
});
