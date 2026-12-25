import { Codes, NameGuard, OPTED_OUT } from './ai-names';
import type { RosterPerson } from './ai-names';

const person = (id: string, name: string, excluded = false): RosterPerson => ({
  id,
  name,
  email: `${id}@club.test`,
  excluded,
  known: true,
});

const ROSTER = [
  person('linh', 'Nguyễn Khánh Linh'),
  person('tuan', 'Trần Anh Tuấn'),
  person('thuy', 'Lê Thị Thủy'),
  person('tho', 'Phạm Anh Thơ'),
  person('mai', 'Mai Phạm'),
  person('ngoc1', 'Bảo Ngọc'),
  person('ngoc2', 'Như Ngọc'),
  person('hidden', 'Đỗ Quốc Việt', true),
];

const guardOf = (roster = ROSTER, codes = new Codes()) =>
  new NameGuard(roster, codes, 'một thành viên cũ');

describe('Codes', () => {
  it('keeps one code per record and continues from a stored map', () => {
    const codes = new Codes({ P1: 'a', S1: 'x' });
    expect(codes.of('person', 'a')).toBe('P1');
    expect(codes.of('person', 'b')).toBe('P2');
    expect(codes.of('song', 'y')).toBe('S2');
    expect(codes.id('song', 'S2')).toBe('y');
    expect(codes.id('person', 'S2')).toBeNull();
    expect(codes.toJSON()).toEqual({ P1: 'a', P2: 'b', S1: 'x', S2: 'y' });
  });
});

describe('NameGuard.hideNames', () => {
  let guard: NameGuard;
  beforeEach(() => {
    guard = guardOf();
  });

  it.each([
    ['whole name', 'Is Nguyễn Khánh Linh free?', 'Is P1 free?'],
    ['given name', 'Is Linh free?', 'Is P1 free?'],
    ['two given names', 'hỏi Khánh Linh nhé', 'hỏi P1 nhé'],
    ['family and given name', 'Ask Linh Nguyễn.', 'Ask P1.'],
    ['no accents, lower case', 'is khanh linh free', 'is P1 free'],
    ['other tone placement', 'Thuỷ hát bài gì?', 'P1 hát bài gì?'],
    ['start of a sentence', 'Ok. Hỏi Linh nhé', 'Ok. Hỏi P1 nhé'],
    ['name after a form of address', 'nhờ Chị Linh hát', 'nhờ Chị P1 hát'],
    ['name after two of them', 'Hỏi Bạn Linh nhé', 'Hỏi Bạn P1 nhé'],
    ['name in capitals', 'TÌM GIỜ CHO LINH VÀ MAI', 'TÌM GIỜ CHO P1 VÀ P2'],
  ])('replaces a %s', (_name, typed, sent) => {
    expect(guard.hideNames(typed)).toBe(sent);
  });

  it.each([
    ['another word with the same letters', 'tuần này tập gì?'],
    ['an everyday word', 'mai tập lúc mấy giờ?'],
    ['an artist with the same given name', 'Add a song by Hà Anh Tuấn'],
    ['a song title', 'Add Nàng Thơ to song ideas'],
  ])('leaves %s alone', (_name, typed) => {
    expect(guard.hideNames(typed)).toBe(typed);
  });

  it('does not guess between two members', () => {
    expect(guard.hideNames('Is Ngọc free?')).toBe(
      'Is someone called Ngọc free?',
    );
    expect(guard.hideNames('Is Bảo Ngọc free?')).toBe('Is P1 free?');
  });

  it('never gives a code to someone who opted out', () => {
    expect(guard.hideNames('Can Đỗ Quốc Việt sing?')).toBe(
      `Can ${OPTED_OUT} sing?`,
    );
    expect(guard.hideNames('viet@club.test')).toBe('[email removed]');
    expect(guard.hideNames('hidden@club.test')).toBe(OPTED_OUT);
  });

  it('removes addresses and links', () => {
    expect(
      guard.hideNames('mail linh@club.test, see https://x.test/a?b=1 now'),
    ).toBe('mail P1, see [link removed] now');
    expect(guard.hideNames('họp ở meet.google.com/abc-defg nhé')).toBe(
      'họp ở [link removed] nhé',
    );
    for (const link of ['club.example:8443/join/abc', 'club.example?invite=a'])
      expect(guard.hideNames(`join ${link} ok`)).toBe('join [link removed] ok');
    for (const plain of ['Bài 1/2, 19.30/20.30', 'Thêm Mr.Siro ft.JustaTee'])
      expect(guard.hideNames(plain)).toBe(plain);
    expect(guard.hideNames('Hỏi Linh.Khi nào rảnh?')).toBe(
      'Hỏi P1.Khi nào rảnh?',
    );
  });

  describe('for somebody who shares no show with them', () => {
    /** The reader finds only Tuấn in the app, and sees nobody's address but that one. */
    const readerOf = (codes = new Codes()) =>
      guardOf(
        ROSTER.map((p) => ({
          ...p,
          known: p.id === 'tuan',
          email: p.id === 'tuan' ? p.email : null,
        })),
        codes,
      );

    it.each([
      'Is Linh free?',
      'Is khanh linh free?',
      'Is Ngọc free?',
      'Can Đỗ Quốc Việt sing?',
      'Sáng tác: Phạm Anh Thơ',
    ])('hides the name in "%s" and gives back only that', (typed) => {
      const reader = readerOf();
      const sent = reader.hideNames(typed);
      expect(sent).toMatch(/\bP1\b/);
      expect(sent).not.toMatch(/Linh|linh|Ngọc|Việt|Thơ|opted out/);
      expect(reader.showNames(sent)).toBe(typed);
      expect(reader.showNames(reader.hideFullNames(typed))).toBe(typed);
    });

    it('never says whose address it is', () => {
      const typed = 'linh@club.test, tuan@club.test or hidden@club.test';
      const sent = '[email removed], P1 or [email removed]';
      expect(readerOf().hideNames(typed)).toBe(sent);
      expect(readerOf().hideFullNames(typed)).toBe(sent);
    });

    it('keeps the words with the chat, as a code that no tool takes for a member', () => {
      const codes = new Codes();
      const reader = readerOf(codes);
      expect(reader.hideNames('Linh và Tuấn, Linh')).toBe('P1 và P2, P1');
      expect(reader.isExcluded(codes.id('person', 'P1')!)).toBe(true);
      const later = readerOf(new Codes(codes.toJSON()));
      expect(later.showNames('P1 và P2')).toBe('Linh và Trần Anh Tuấn');
    });

    it('means the one they can know when several have the name', () => {
      const reader = guardOf(
        ROSTER.map((p) => ({ ...p, known: p.id === 'ngoc2' })),
      );
      const sent = reader.hideNames('Is Ngọc free?');
      expect(reader.showNames(sent)).toBe('Is Như Ngọc free?');
    });
  });

  it('touches only whole names in club text', () => {
    expect(guard.hideFullNames('Nàng Thơ')).toBe('Nàng Thơ');
    expect(guard.hideFullNames('Sáng tác: Phạm Anh Thơ')).toBe('Sáng tác: P1');
    // A singer, and a member called Trần Anh Tuấn.
    expect(guard.hideFullNames('Hà Anh Tuấn')).toBe('Hà Anh Tuấn');
  });

  it('keeps a room apart from the code of a person', () => {
    const sent = guard.hideNames('Tập ở P5 với Linh, không phải P301');
    expect(sent).toBe('Tập ở P.5 với P1, không phải P301');
    expect(guard.showNames(sent)).toBe(
      'Tập ở P5 với Nguyễn Khánh Linh, không phải P301',
    );
  });

  it('keeps a title apart from it too, and gives back what was written', () => {
    guard.label('linh');
    for (const [written, sent] of [
      ['Liên Khúc P1', 'Liên Khúc P.1'],
      ['Phòng P.1', 'Phòng P..1'],
      ['Phòng P.301', 'Phòng P.301'],
      ['MP3', 'MP3'],
    ]) {
      expect(guard.escapeCodes(written)).toBe(sent);
      expect(guard.showNames(sent)).toBe(written);
    }
    expect(guard.showNames('P1')).toBe('Nguyễn Khánh Linh');
  });

  it('stays fast on a message full of empty lines', () => {
    const crowd = Array.from({ length: 200 }, (_, i) =>
      person(`m${i}`, 'Nguyễn Khánh Linh'),
    );
    const typed = '\n'.repeat(5000) + 'Khánh Linh '.repeat(27);
    const start = performance.now();
    guardOf(crowd).hideNames(typed);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('NameGuard.streamNames', () => {
  const guard = guardOf(
    ROSTER,
    new Codes({ P1: 'linh', P2: 'left', P12: 'tuan', S1: 'song' }),
  );
  const reply = 'P1 and P12, then P1. An MP3 for P3, S1. Medley P.1, MP.1, P.';
  const shown =
    'Nguyễn Khánh Linh and Trần Anh Tuấn, then Nguyễn Khánh Linh. An MP3 for P3, S1. Medley P1, MP.1, P.';

  it.each([1, 2, 3, 5, 100])('restores codes cut every %i characters', (n) => {
    const stream = guard.streamNames();
    let out = '';
    for (let i = 0; i < reply.length; i += n)
      out += stream.push(reply.slice(i, i + n));
    expect(out + stream.end()).toBe(shown);
  });

  it('says who it was without a name when somebody has left the club since', () => {
    expect(guard.showNames('P2 và P1')).toBe(
      'một thành viên cũ và Nguyễn Khánh Linh',
    );
  });

  it('sends the last word when the text ends', () => {
    const stream = guard.streamNames();
    expect(stream.push('Ask P1')).toBe('Ask ');
    expect(stream.end()).toBe('Nguyễn Khánh Linh');
  });
});
