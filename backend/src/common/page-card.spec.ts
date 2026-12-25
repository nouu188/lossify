import { joinCodeOf, withCard } from './page-card';

const page = `<head>
    <meta name="description" content="Old" />
    <meta name="referrer" content="origin" />
    <title>Lossify</title>
  </head>`;
const url = 'https://club.example/join/some-code';

it('finds a code only in the address of a link into a club', () => {
  expect(joinCodeOf('/join/AbC-_123')).toBe('AbC-_123');
  expect(joinCodeOf('/Join/AbC-_123/')).toBe('AbC-_123');
  for (const path of [
    '/',
    '/join',
    '/join/short',
    '/join/some-code/request',
    '/app/join/some-code',
    '/join/%22%3E%3Cscript',
    `/join/${'x'.repeat(65)}`,
  ])
    expect(joinCodeOf(path)).toBeUndefined();
});

it('puts one title and one description in the place of the old ones, and leaves the rest', () => {
  const html = withCard(page, { url, card: null });
  expect(html.match(/<title>/g)).toHaveLength(1);
  expect(html.match(/name="description"/g)).toHaveLength(1);
  expect(html).not.toContain('Old');
  expect(html).toContain('<meta name="referrer" content="origin" />');
  expect(html).toContain(
    '<meta property="og:image" content="https://club.example/share-card.png" />',
  );
});

it('never lets the name of a club be more than a name', () => {
  const html = withCard(page, {
    url,
    card: { clubName: `"'><b>$&</b> & co`, isAsk: true },
  });
  const escaped = '&quot;&#39;&gt;&lt;b&gt;$&amp;&lt;/b&gt; &amp; co';
  expect(html).toContain(`<title>Đăng ký tham gia ${escaped}</title>`);
  expect(html).toContain(
    `<meta property="og:title" content="Đăng ký tham gia ${escaped}" />`,
  );
});
