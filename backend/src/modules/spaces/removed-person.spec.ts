import { LIMITS } from '../../contracts/api';
import type { SongPart } from '../../contracts/api';
import { placesOf, putBack } from './removed-person';

const part = (id: string, ...memberIds: string[]): SongPart => ({
  id,
  name: id,
  memberIds,
});
const place = (partId: string, index = 0) => ({ songId: 's', partId, index });

describe('placesOf', () => {
  it('finds every part of a person and where they stand on it', () => {
    const songs = [
      { id: 's1', parts: [part('vocal', 'an', 'linh'), part('rap', 'linh')] },
      { id: 's2', parts: [part('bass', 'an')] },
    ];
    expect(placesOf(songs, 'linh')).toEqual([
      { songId: 's1', partId: 'vocal', index: 1 },
      { songId: 's1', partId: 'rap', index: 0 },
    ]);
  });
});

describe('putBack', () => {
  it('puts the person where they were, next to whoever took over', () => {
    const parts = [part('vocal', 'an', 'duy'), part('rap', 'mai')];
    expect(putBack(parts, [place('vocal', 1), place('rap')], 'linh')).toEqual({
      parts: [part('vocal', 'an', 'linh', 'duy'), part('rap', 'linh', 'mai')],
      changed: true,
      missed: false,
    });
  });

  it('goes to the end when fewer people are left', () => {
    expect(putBack([part('vocal')], [place('vocal', 3)], 'linh').parts).toEqual(
      [part('vocal', 'linh')],
    );
  });

  it('changes nothing for somebody who is on the part again', () => {
    const parts = [part('vocal', 'linh')];
    expect(putBack(parts, [place('vocal')], 'linh')).toEqual({
      parts,
      changed: false,
      missed: false,
    });
  });

  it('says so when a part is gone or full', () => {
    const full = part(
      'choir',
      ...Array.from({ length: LIMITS.membersPerPart }, (_, i) => `p${i}`),
    );
    expect(putBack([full], [place('choir')], 'linh')).toEqual({
      parts: [full],
      changed: false,
      missed: true,
    });
    const result = putBack(
      [part('vocal')],
      [place('vocal'), place('gone')],
      'linh',
    );
    expect(result).toEqual({
      parts: [part('vocal', 'linh')],
      changed: true,
      missed: true,
    });
  });
});
