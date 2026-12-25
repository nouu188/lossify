import { zonedParts } from '../contracts/logic';
import { languageOf, textsFor } from './texts';

const TZ = 'Asia/Ho_Chi_Minh';
const at = (iso: string) => zonedParts(new Date(iso), TZ);
const vi = textsFor('vi').suggestion;
const en = textsFor('en').suggestion;
/** People see an ordinary space where the text keeps a date on one line. */
const seen = (text: string) => text.replaceAll('\u00a0', ' ');

describe('the texts of the server', () => {
  it('are Vietnamese for whoever has not chosen', () => {
    expect([null, undefined, 'fr'].map(languageOf)).toEqual(['vi', 'vi', 'vi']);
    expect(textsFor(null).firstSection).toBe('Phần 1');
    expect(textsFor('en').firstSection).toBe('Section 1');
  });

  it('write a day the way each language does', () => {
    const saturday = at('2026-12-26T12:00:00Z');
    expect(seen(vi.planRehearsal(saturday))).toBe(
      'Xếp lịch tập thứ Bảy 26/12, 19:00',
    );
    expect(en.planRehearsal(saturday)).toBe(
      'Plan a rehearsal on Sat 26 Dec, 19:00',
    );
    const [from, to] = [at('2026-12-27T15:00:00Z'), at('2026-12-27T18:00:00Z')];
    expect(seen(vi.planRehearsal(from))).toBe(
      'Xếp lịch tập Chủ nhật 27/12, 22:00',
    );
    expect(seen(vi.fromTo(from, to))).toBe('CN 27/12, 22:00–01:00 hôm sau');
    expect(seen(vi.fromTo(at('2027-01-02T12:00:00Z'), from))).toMatch(
      /^T7 2\/1, 19:00–/,
    );
    expect(seen(vi.fromTo(from, from))).toBe('CN 27/12, 22:00–22:00');
  });

  it('name one person, two, and a few of many', () => {
    const said = (names: string[], more = 0) =>
      vi.doubleBooked({ names, more });
    expect(said(['An'])).toBe('An có buổi tập khác cùng giờ.');
    expect(said(['An', 'Bình'])).toBe('An và Bình có buổi tập khác cùng giờ.');
    expect(said(['An', 'Bình', 'Chi'], 3)).toBe(
      'An, Bình, Chi và 3 người khác có buổi tập khác cùng giờ.',
    );
    expect(en.notFree({ names: ['An', 'Bình'], more: 3 })).toBe(
      "An, Bình and 3 more haven't marked this whole time as free.",
    );
  });

  it('leave out an artist that nobody has filled in', () => {
    expect(vi.songExists({ song: 'Tình Cờ', artist: 'Ngọt' })).toBe(
      'Chương trình đã có “Tình Cờ” của Ngọt.',
    );
    expect(vi.songExists({ song: 'Tình Cờ', artist: '' })).toBe(
      'Chương trình đã có “Tình Cờ”.',
    );
  });
});
