import { Controller, Get, Sse } from '@nestjs/common';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Subject, lastValueFrom } from 'rxjs';
import { FairShareInterceptor } from './fair-share.interceptor';

@Controller()
class Routes {
  @Get() page() {}
  @Sse() live() {
    return new Subject<never>();
  }
}

const nextTurn = () => new Promise((resolve) => setImmediate(resolve));

describe('FairShareInterceptor', () => {
  let fair: FairShareInterceptor;
  beforeEach(() => (fair = new FairShareInterceptor()));

  /** Sends a request whose handler runs until `finish` or `fail`. */
  function ask(person?: string, handler: keyof Routes = 'page') {
    const answer = new Subject<string>();
    const state = { started: false };
    const ctx = {
      // eslint-disable-next-line @typescript-eslint/unbound-method -- only its metadata is read
      getHandler: () => Routes.prototype[handler],
      switchToHttp: () => ({
        getRequest: () => ({ viewer: person && { userId: person } }),
      }),
    } as unknown as ExecutionContext;
    const next: CallHandler = {
      handle: () => {
        state.started = true;
        return answer;
      },
    };
    const done = fair
      .intercept(ctx, next)
      .then((result) => lastValueFrom(result))
      .catch(() => 'failed');
    return Object.assign(state, {
      done,
      finish: () => (answer.next('ok'), answer.complete()),
      fail: () => answer.error(new Error('no')),
    });
  }
  const started = (requests: { started: boolean }[]) =>
    requests.filter((r) => r.started).length;

  it('a fifth request waits for one of the same person, however that one ends', async () => {
    const mine = Array.from({ length: 6 }, () => ask('tam'));
    await nextTurn();
    expect(started(mine)).toBe(4);
    mine[0].finish();
    await mine[0].done;
    await nextTurn();
    await nextTurn();
    expect(started(mine)).toBe(5);
    mine[1].fail();
    await expect(mine[1].done).resolves.toBe('failed');
    await nextTurn();
    await nextTurn();
    expect(started(mine)).toBe(6);
  });

  it('nobody waits for somebody else, for live updates or for people who are not signed in', async () => {
    const live = Array.from({ length: 6 }, () => ask('tam', 'live'));
    const crowd = Array.from({ length: 6 }, () => ask());
    const tam = Array.from({ length: 6 }, () => ask('tam'));
    const minh = ask('minh');
    await nextTurn();
    expect([live, crowd, tam].map(started)).toEqual([6, 6, 4]);
    expect(minh.started).toBe(true);
  });
});
