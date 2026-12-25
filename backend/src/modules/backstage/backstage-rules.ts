import type { SpaceAccess } from '../../common/access.service';
import { AppError, forbidden } from '../../common/app-error';
import { BACKSTAGE } from '../../contracts/constants';
import { DAY, pictureDay } from '../../contracts/logic';
import { because } from '../../contracts/problems';
import type { Prisma } from '../../generated/prisma/client';

export const daysAgo = (now: number, days: number) =>
  new Date(now - days * DAY);

/** This picture would still be shown if nobody kept it. The same limits as in `isInTime`. */
export const showsAll = (
  show: { eventAt: Date },
  picture: { createdAt: Date },
  now: number,
): boolean =>
  show.eventAt > daysAgo(now, BACKSTAGE.daysAfter) &&
  picture.createdAt > daysAgo(now, BACKSTAGE.mostDays);

/** Its time is not over. The end follows from the date of the show, so a new date moves it for all. */
export const isInTime = (now: number) =>
  ({
    OR: [
      {
        isKept: false,
        createdAt: { gt: daysAgo(now, BACKSTAGE.mostDays) },
        space: { eventAt: { gt: daysAgo(now, BACKSTAGE.daysAfter) } },
      },
      {
        isKept: true,
        space: { eventAt: { gt: daysAgo(now, BACKSTAGE.keptDaysAfter) } },
      },
    ],
  }) satisfies Prisma.BackstagePictureWhereInput;

/** What can be seen. */
export const isThere = (now: number) =>
  ({
    ...isInTime(now),
    removedAt: null,
  }) satisfies Prisma.BackstagePictureWhereInput;

/** null: may add. Admins always may, until two weeks after the show. */
export function whyNotAdd(
  access: Pick<SpaceAccess, 'canManage'> & {
    space: { eventAt: Date };
    workspace: { membersAddPictures: boolean };
  },
  now: number,
): AppError | null {
  if (now > access.space.eventAt.getTime() + BACKSTAGE.addDays * DAY)
    return new AppError(409, 'limit/reached', because('backstage/over'));
  if (!access.canManage && !access.workspace.membersAddPictures)
    return forbidden(because('backstage/only-admins'));
  return null;
}

/** On the day of the show, until it begins, its admins are asked for one picture of the stage, for the next team there. */
export const isStageTime = (
  eventAt: Date,
  now: number,
  timezone: string,
): boolean =>
  now < eventAt.getTime() &&
  pictureDay(eventAt, timezone) === pictureDay(now, timezone);
