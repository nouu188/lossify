import { AppError } from '../../common/app-error';
import { DAY } from '../../contracts/logic';
import { isStageTime, whyNotAdd } from './backstage-rules';

const TZ = 'Asia/Ho_Chi_Minh';
const at = (time: string) => Date.parse(`${time}+07:00`);

describe('who may add a backstage picture', () => {
  const SHOW = at('2027-01-14T19:00');
  const why = (canManage: boolean, membersAddPictures: boolean, now: number) =>
    whyNotAdd(
      {
        canManage,
        space: { eventAt: new Date(SHOW) },
        workspace: { membersAddPictures },
      },
      now,
    );

  it('is everybody in the show, or only its admins if the club wants it so', () => {
    expect(why(false, true, SHOW)).toBeNull();
    expect(why(true, false, SHOW)).toBeNull();
    const refused = why(false, false, SHOW);
    expect(refused).toBeInstanceOf(AppError);
    expect(refused).toMatchObject({
      status: 403,
      because: { reason: 'backstage/only-admins' },
    });
  });

  it('is nobody any more two weeks after the show', () => {
    expect(why(false, true, SHOW + 14 * DAY)).toBeNull();
    for (const canManage of [false, true])
      expect(why(canManage, true, SHOW + 14 * DAY + 1)).toMatchObject({
        status: 409,
        because: { reason: 'backstage/over' },
      });
  });
});

it('asks for the stage from six in the morning until the show begins', () => {
  const evening = new Date(at('2027-01-14T19:00'));
  const asks = (time: string, show = evening) =>
    isStageTime(show, at(time), TZ);
  expect(asks('2027-01-14T05:59')).toBe(false);
  expect(asks('2027-01-14T06:00')).toBe(true);
  expect(asks('2027-01-14T18:59')).toBe(true);
  expect(asks('2027-01-14T19:00')).toBe(false);
  // One that begins after midnight belongs to the evening before.
  const late = new Date(at('2027-01-15T00:30'));
  expect(asks('2027-01-14T20:00', late)).toBe(true);
  expect(asks('2027-01-15T00:29', late)).toBe(true);
});
