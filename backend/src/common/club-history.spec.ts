import { showChanges } from './club-history';
import { parseChanges } from './json-columns';

const show = {
  name: 'Spring Night',
  eventAt: new Date('2027-03-20T12:30:00.000Z'),
  venue: '',
};

describe('showChanges', () => {
  it('lists only what is different, with the old and the new value', () => {
    const later = new Date('2027-03-21T12:30:00.000Z');
    expect(
      showChanges(show, { ...show, eventAt: later, venue: 'Hội trường A' }),
    ).toEqual([
      {
        field: 'date',
        before: '2027-03-20T12:30:00.000Z',
        after: '2027-03-21T12:30:00.000Z',
      },
      { field: 'venue', before: '', after: 'Hội trường A' },
    ]);
  });

  it('is empty when the same moment comes as another object', () => {
    const same = { ...show, eventAt: new Date(show.eventAt) };
    expect(showChanges(show, same)).toEqual([]);
  });
});

describe('parseChanges', () => {
  it('reads what was written, and nothing as no changes', () => {
    const changes = showChanges(show, { ...show, name: 'Summer Night' });
    expect(parseChanges(JSON.parse(JSON.stringify(changes)))).toEqual(changes);
    expect(parseChanges(null)).toEqual([]);
  });
});
