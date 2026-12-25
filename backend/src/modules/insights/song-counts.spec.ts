import {
  countReadySongs,
  countSilent,
  partsNeeded,
  songsPerPerson,
  sumReadiness,
} from './song-counts';

const part = (name: string, ...memberIds: string[]) => ({
  id: `${name}-${memberIds.join('-')}`,
  name,
  memberIds,
});

describe('sumReadiness', () => {
  it('counts a person once per song, and nobody who left the song', () => {
    const takes = [
      { memberId: 'an', readiness: 'ready' as const },
      { memberId: 'left', readiness: 'learning' as const },
    ];
    const songs = [
      { parts: [part('Vocals', 'an'), part('Guitar', 'an', 'lan')], takes },
      { parts: [part('Vocals', 'an')], takes: [] },
      { parts: [], takes },
    ];
    expect(sumReadiness(songs)).toEqual({
      ready: 1,
      nearly: 0,
      learning: 0,
      unsaid: 2,
    });
  });
});

describe('songs of a show', () => {
  const said = (memberId: string, readiness: 'ready' | 'nearly') => ({
    memberId,
    readiness,
  });
  const duet = [part('Vocals', 'an'), part('Guitar', 'an', 'lan')];

  it('are ready when nobody is missing and everybody says so', () => {
    const songs = [
      { parts: duet, takes: [said('an', 'ready'), said('lan', 'ready')] },
      { parts: duet, takes: [said('an', 'ready'), said('lan', 'nearly')] },
      { parts: duet, takes: [said('an', 'ready')] },
      { parts: [...duet, part('Bass')], takes: [said('an', 'ready')] },
      { parts: [], takes: [] },
    ];
    expect(countReadySongs(songs)).toBe(1);
  });

  it('have people who said nothing, each counted once', () => {
    const songs = [
      { parts: duet, takes: [{ memberId: 'an', readiness: null }] },
      { parts: duet, takes: [said('lan', 'nearly')] },
    ];
    expect(countSilent(songs)).toBe(2);
  });
});

describe('partsNeeded', () => {
  const club = ['Vocals', 'Bass', 'Electric guitar', 'Violin', 'Harp'];

  it('keeps the order of the club and adds parts that only songs use, by name', () => {
    const songs = [
      { parts: [part('Trống', 'an'), part('Đàn tranh'), part('Vocals', 'an')] },
    ];
    const names = partsNeeded([{ spaceId: 's', songs }], club, [['Bass']]).map(
      (p) => p.name,
    );
    expect(names).toEqual(['Vocals', 'Bass', 'Đàn tranh', 'Trống']);
  });

  it('counts songs, songs with a gap, and people who can do it', () => {
    const shows = [
      { spaceId: 'one', songs: [{ parts: [part('Vocals', 'an', 'lan')] }] },
      {
        spaceId: 'two',
        songs: [
          { parts: [part('vocals ', 'an'), part('Vocals'), part('Bass')] },
        ],
      },
    ];
    const people = [['Vocals', 'Guitar'], ['Guitar'], ['Violin'], []];
    const none = { songs: 0, open: 0, openIn: null };
    const inTwo = { open: 1, openIn: 'two' };
    expect(partsNeeded(shows, club, people)).toEqual([
      { name: 'Vocals', songs: 2, ...inTwo, people: 1, chose: 1 },
      { name: 'Bass', songs: 1, ...inTwo, people: 0, chose: 0 },
      // "Guitar" is enough for "Electric guitar", as in the cast picker.
      { name: 'Electric guitar', ...none, people: 2, chose: 0 },
      { name: 'Violin', ...none, people: 1, chose: 1 },
    ]);
  });

  it('agrees with the to-do list: a song that needs people has an open part', () => {
    const songs = [{ parts: [part('Bass', 'an'), part('Bass')] }];
    expect(partsNeeded([{ spaceId: 's', songs }], club, [])[0].open).toBe(1);
  });
});

describe('songsPerPerson', () => {
  it('counts a song once, however many parts somebody has in it', () => {
    const load = songsPerPerson([
      {
        spaceId: 'one',
        songs: [
          { parts: [part('Vocals', 'an'), part('Guitar', 'an', 'lan')] },
          { parts: [part('Vocals', 'an')] },
        ],
      },
      {
        spaceId: 'two',
        songs: [{ parts: [part('Bass', 'an')] }, { parts: [part('Bass')] }],
      },
    ]);
    expect(Object.fromEntries(load)).toEqual({
      an: { songs: 3, shows: ['one', 'two'] },
      lan: { songs: 1, shows: ['one'] },
    });
  });
});
