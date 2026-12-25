import type { LeftShows } from '../../common/data-cleanup';
import type { RequestContext } from '../../common/request-context';
import { RealtimeHub } from '../realtime/realtime.hub';

/** These are in the club now. People who only see a show with them learn their names and pictures now, too. */
export function publishJoined(
  hub: RealtimeHub,
  { clientId: origin }: RequestContext,
  workspaceId: string,
  ids: string[],
  shows: { spaceId: string }[] = [],
): void {
  hub.publish({
    workspaceId,
    entity: 'members',
    action: 'created',
    ids,
    origin,
  });
  for (const spaceId of new Set(shows.map((s) => s.spaceId)))
    hub.publish({
      workspaceId,
      spaceId,
      entity: 'space-members',
      action: 'updated',
      ids,
      origin,
    });
}

/** These are not in the club any more: open pages load its people, and the shows where that changed something, again. */
export function publishGone(
  hub: RealtimeHub,
  { clientId: origin }: RequestContext,
  workspaceId: string,
  ids: string[],
  { shows, songSpaces }: LeftShows,
): void {
  hub.publish({
    workspaceId,
    entity: 'members',
    action: 'deleted',
    ids,
    origin,
  });
  for (const spaceId of shows)
    hub.publish({
      workspaceId,
      spaceId,
      entity: 'space-members',
      action: 'deleted',
      ids,
      origin,
    });
  for (const spaceId of songSpaces)
    hub.publish({
      workspaceId,
      spaceId,
      entity: 'songs',
      action: 'changed',
      origin,
    });
}
