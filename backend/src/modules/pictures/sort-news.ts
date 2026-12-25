import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { Space } from '../../generated/prisma/client';
import { RealtimeHub } from '../realtime/realtime.hub';

type Show = Pick<Space, 'id' | 'workspaceId'>;

/** However many people sort: every open page of the show asks for the numbers again after each event. */
const SORTING_MS = 10_000;
/** Somebody waits for the first pictures. */
const READING_MS = 5_000;

/** Tells the open pages of a show that its sorting stands somewhere else. */
@Injectable()
export class SortNews implements OnModuleDestroy {
  /** Shows that were told a moment ago. `next`: something came since, and how long to rest after telling that. */
  private readonly resting = new Map<
    string,
    { timer: NodeJS.Timeout; next: number | null }
  >();

  constructor(private readonly hub: RealtimeHub) {}

  /** An admin changed something. `origin`: the tab that did it. */
  tell({ id, workspaceId }: Show, origin?: string): void {
    this.hub.publish({
      workspaceId,
      spaceId: id,
      entity: 'sorting',
      action: 'changed',
      origin,
    });
  }

  /** Somebody has sorted some. */
  tellProgress(show: Show): void {
    this.tellSometimes(show, SORTING_MS);
  }

  /** A look into the folders has found something, or is over. */
  tellReading(show: Show): void {
    this.tellSometimes(show, READING_MS);
  }

  onModuleDestroy(): void {
    for (const { timer } of this.resting.values()) clearTimeout(timer);
  }

  /** The first time at once. What comes soon after it is told together, at the end of the rest. */
  private tellSometimes(show: Show, restMs: number): void {
    const rest = this.resting.get(show.id);
    if (rest) {
      rest.next = restMs;
      return;
    }
    this.tell(show);
    const timer = setTimeout(() => {
      const { next } = this.resting.get(show.id)!;
      this.resting.delete(show.id);
      if (next) this.tellSometimes(show, next);
    }, restMs).unref();
    this.resting.set(show.id, { timer, next: null });
  }
}
