import {
  BeforeApplicationShutdown,
  Injectable,
  MessageEvent,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  Observable,
  Subject,
  defer,
  filter,
  finalize,
  interval,
  map,
  merge,
  of,
  share,
  takeUntil,
  timer,
} from 'rxjs';
import { AppError } from '../../common/app-error';
import { because } from '../../contracts/problems';
import type { WireEvent } from '../../contracts/api';

export interface PublishInput extends Omit<
  WireEvent,
  'v' | 'id' | 'at' | 'yours'
> {
  /** The tab that made the change (RequestContext.clientId). It is only compared, never sent. */
  origin?: string;
  /** Only for free time: the shows this person is in. Whoever runs one of them gets the event; the list is not sent. */
  showIds?: string[];
}
interface HubEvent {
  event: WireEvent;
  origin?: string;
  showIds?: string[];
}
export interface StreamViewer {
  workspaceId: string;
  memberId: string;
  isWorkspaceAdmin: boolean;
  /** The shows they are an admin of. */
  managedSpaceIds: Set<string>;
  spaceIds: Set<string>;
  /** The id this tab gave itself. */
  tab?: string;
  sessionId: string;
  sessionEndsAt: Date;
}

/** How soon a phone finds out that its line is dead. The same number is in the page (use-realtime.ts). */
const HEARTBEAT_MS = 10_000;
const MAX_LIFETIME_MS = 30 * 60_000; // forces periodic re-auth; browser reconnects by itself
/* One stream per visible tab is normal. These stop a script from filling the memory. */
const MAX_PER_PERSON = 10;
const MAX_OPEN = 1000;

function canSee(viewer: StreamViewer, { event: e, showIds }: HubEvent) {
  if (e.workspaceId !== viewer.workspaceId) return false;
  if (viewer.isWorkspaceAdmin) return true;
  const isOwn = e.ids?.includes(viewer.memberId) ?? false;
  // Whoever may see the times: AccessService.freeTimeOf.
  if (e.entity === 'availability')
    return isOwn || !!showIds?.some((id) => viewer.managedSpaceIds.has(id));
  if (e.entity === 'join-requests') return false;
  // Who joined or left the club is for the people who plan.
  if (e.entity === 'members' && e.action !== 'updated')
    return isOwn || viewer.managedSpaceIds.size > 0;
  return !e.spaceId || viewer.spaceIds.has(e.spaceId);
}

/**
 * Events say what to load again, not who was concerned: only a change of free time needs that, is it mine? And not who made
 * the change: the id of a tab would tie all changes of one person together, the anonymous ones too.
 */
function toWire({ event, origin }: HubEvent, { tab }: StreamViewer): WireEvent {
  return {
    ...event,
    ids: event.entity === 'availability' ? event.ids : undefined,
    yours: (origin !== undefined && origin === tab) || undefined,
  };
}

@Injectable()
export class RealtimeHub implements BeforeApplicationShutdown {
  private readonly epoch = randomBytes(4).toString('hex');
  private seq = 0;
  private readonly open = new Set<{ memberId: string }>();
  private readonly changes$ = new Subject<HubEvent>();
  private readonly kick$ = new Subject<string>();
  private readonly shutdown$ = new Subject<void>();
  private readonly heartbeat$ = interval(HEARTBEAT_MS).pipe(share()); // ONE timer for all streams

  get connectionCount(): number {
    return this.open.size;
  }
  private get lastId(): string {
    return `${this.epoch}-${this.seq}`;
  }

  /** Call ONLY after the transaction committed, once for each kind of thing that has to be loaded again. */
  publish({ showIds, origin, ...change }: PublishInput): void {
    const id = `${this.epoch}-${++this.seq}`;
    this.changes$.next({
      event: { ...change, v: 1, id, at: new Date().toISOString() },
      origin,
      showIds,
    });
  }

  disconnectMember(memberId: string): void {
    this.kick$.next(memberId);
  }

  disconnectSession(sessionId: string): void {
    this.kick$.next(sessionId);
  }

  /** Fails with 429 before anything is sent when too many streams are open. */
  stream(viewer: StreamViewer): Observable<MessageEvent> {
    return defer(() => {
      this.assertFree(viewer.memberId);
      const connection = { memberId: viewer.memberId };
      this.open.add(connection);
      const sessionLeftMs = viewer.sessionEndsAt.getTime() - Date.now();
      // Always set `id` explicitly: Nest 11 otherwise auto-numbers per connection and breaks Last-Event-ID.
      const hello$ = of<MessageEvent>({
        type: 'hello',
        id: this.lastId,
        retry: 1000 + Math.floor(Math.random() * 4000),
        data: { v: 1, epoch: this.epoch },
      });
      const changes$ = this.changes$.pipe(
        filter((e) => canSee(viewer, e)),
        map((change): MessageEvent => ({
          type: 'change',
          id: change.event.id,
          data: toWire(change, viewer),
        })),
      );
      const ping$ = this.heartbeat$.pipe(
        map((): MessageEvent => ({ type: 'ping', id: this.lastId, data: '1' })),
      );
      return merge(hello$, changes$, ping$).pipe(
        takeUntil(
          merge(
            this.shutdown$,
            this.kick$.pipe(
              filter((id) => id === viewer.memberId || id === viewer.sessionId),
            ),
            timer(
              Math.min(MAX_LIFETIME_MS + Math.random() * 60_000, sessionLeftMs),
            ),
          ),
        ),
        finalize(() => {
          this.open.delete(connection);
        }), // runs on client disconnect too (Nest unsubscribes on socket close)
      );
    });
  }

  private assertFree(memberId: string): void {
    const own = [...this.open].filter((c) => c.memberId === memberId).length;
    if (own >= MAX_PER_PERSON)
      throw new AppError(429, 'rate-limited', because('too-many-tabs'));
    if (this.open.size >= MAX_OPEN)
      throw new AppError(429, 'rate-limited', because('too-many-people'));
  }

  beforeApplicationShutdown(): void {
    this.shutdown$.next();
    this.shutdown$.complete();
  }
}
