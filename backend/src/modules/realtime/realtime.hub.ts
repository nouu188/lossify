import {
  BeforeApplicationShutdown,
  Inject,
  Injectable,
  MessageEvent,
  Optional,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  NEVER,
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
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import { EVENTS_BYE } from '../../contracts/constants';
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
  /** Of a member or a session. null: everybody. */
  private readonly kick$ = new Subject<string | null>();
  private readonly shutdown$ = new Subject<void>();
  private readonly heartbeat$ = interval(HEARTBEAT_MS).pipe(share()); // ONE timer for all streams
  /** Then the page opens a new one, and access is checked again. */
  private readonly lifetimeMs: number;

  constructor(@Optional() @Inject(ENV) env?: Env) {
    this.lifetimeMs = (env?.STREAM_SECONDS ?? 1_800) * 1_000;
  }

  get connectionCount(): number {
    return this.open.size;
  }
  /** Of the last event. Whoever knows the same one has missed nothing. */
  get lastId(): string {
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

  /** Another process answers from now on: whoever listens here would hear nothing any more. */
  disconnectAll(): void {
    this.kick$.next(null);
  }

  /** Nobody can say what has changed: every page comes back, hears another id, and loads everything again. */
  startOver(): void {
    this.seq++;
    this.disconnectAll();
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
      // Not all at once, when many have opened theirs at the same moment.
      const lifetime = this.lifetimeMs * (0.9 + Math.random() * 0.1);
      const over$ = timer(lifetime).pipe(share());
      const bye$ = over$.pipe(
        map((): MessageEvent => ({
          type: EVENTS_BYE,
          id: this.lastId,
          data: '1',
        })),
      );
      return merge(
        merge(hello$, changes$, ping$).pipe(takeUntil(over$)),
        bye$,
      ).pipe(
        takeUntil(
          merge(
            this.shutdown$,
            this.kick$.pipe(
              filter(
                (id) =>
                  id === null ||
                  id === viewer.memberId ||
                  id === viewer.sessionId,
              ),
            ),
            // A longer time does not fit into a timer.
            sessionLeftMs <= lifetime ? timer(sessionLeftMs) : NEVER,
          ),
        ),
        finalize(() => {
          this.open.delete(connection);
        }), // runs on client disconnect too (Nest unsubscribes on socket close)
      );
    });
  }

  assertFree(memberId: string): void {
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
