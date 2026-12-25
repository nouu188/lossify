/** What /join/:code opens: the club, and whether people can only ask to join with it. */
export interface JoinCard {
  clubName: string;
  isAsk: boolean;
}

/** The size of frontend/public/share-card.png. */
const PICTURE = { file: '/share-card.png', width: 1200, height: 630 };

const ESCAPED: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escaped = (text: string): string =>
  text.replace(/[&<>"']/g, (sign) => ESCAPED[sign]);

/** Always Vietnamese: a chat draws this once for everybody, and nobody has chosen a language there. */
function wordsFor(card: JoinCard | null): [title: string, description: string] {
  if (!card)
    return [
      'Lossify',
      'Bài hát, phân công và lịch tập của câu lạc bộ âm nhạc.',
    ];
  const { clubName, isAsk } = card;
  return isAsk
    ? [
        `Đăng ký tham gia ${clubName}`,
        'Đăng nhập bằng Google, chọn giọng hát, nhạc cụ rồi đăng ký. Câu lạc bộ sẽ duyệt.',
      ]
    : [`Tham gia ${clubName}`, 'Mở link và đăng nhập để vào câu lạc bộ.'];
}

/** The code in the address of a page. Only such an address is worth a look into the database. */
export const joinCodeOf = (path: string): string | undefined =>
  /^\/join\/([\w-]{6,64})\/?$/i.exec(path)?.[1];

/** The page with a title and what Facebook, Messenger and Zalo show under a link to it. */
export function withCard(
  html: string,
  { url, card }: { url: string; card: JoinCard | null },
): string {
  const [title, description] = wordsFor(card).map(escaped);
  const meta = (kind: 'name' | 'property', key: string, content: string) =>
    `<meta ${kind}="${key}" content="${content}" />`;
  const tags = [
    `<title>${title}</title>`,
    meta('name', 'description', description),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', 'Lossify'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('property', 'og:image', new URL(PICTURE.file, url).href),
    meta('property', 'og:image:width', String(PICTURE.width)),
    meta('property', 'og:image:height', String(PICTURE.height)),
    meta('name', 'twitter:card', 'summary_large_image'),
  ].join('\n    ');
  // Functions, because "$&" in the name of a club would mean something in a text.
  return html
    .replace(/<meta name="description"[^>]*>\s*/, () => '')
    .replace(/<title>[^<]*<\/title>/, () => tags);
}
