import type { RealtimeHub } from '../realtime/realtime.hub';
import { SortNews } from './sort-news';

const show = { id: 'show', workspaceId: 'club' };

describe('SortNews', () => {
  const publish = jest.fn();
  let news: SortNews;
  beforeEach(() => {
    jest.useFakeTimers();
    publish.mockClear();
    news = new SortNews({ publish } as unknown as RealtimeHub);
  });
  afterEach(() => jest.useRealTimers());

  it('tells at once, then what came since at most every ten seconds', () => {
    for (let second = 0; second < 60; second++) {
      for (let i = 0; i < 20; i++) news.tellProgress(show);
      jest.advanceTimersByTime(1000);
    }
    // At 0, 10, 20 … 60 seconds.
    expect(publish).toHaveBeenCalledTimes(7);
    expect(publish).toHaveBeenLastCalledWith({
      workspaceId: 'club',
      spaceId: 'show',
      entity: 'sorting',
      action: 'changed',
      origin: undefined,
    });
    jest.advanceTimersByTime(60_000);
    expect(publish).toHaveBeenCalledTimes(7);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('is twice as fast while people wait for the first pictures', () => {
    for (let second = 0; second < 20; second++) {
      news.tellReading(show);
      jest.advanceTimersByTime(1000);
    }
    expect(publish).toHaveBeenCalledTimes(5);
    // They sort now, and it is told as rarely as ever.
    publish.mockClear();
    for (let second = 0; second < 40; second++) {
      news.tellProgress(show);
      jest.advanceTimersByTime(1000);
    }
    expect(publish.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it('holds up neither another show nor what an admin does', () => {
    news.tellProgress(show);
    news.tellProgress({ ...show, id: 'other' });
    news.tell(show, 'tab');
    news.tell(show);
    expect(publish).toHaveBeenCalledTimes(4);
    news.tellProgress(show);
    news.onModuleDestroy();
    jest.advanceTimersByTime(60_000);
    expect(publish).toHaveBeenCalledTimes(4);
  });
});
