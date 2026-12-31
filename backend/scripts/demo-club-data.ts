import type {
  Cover,
  GearAnswer,
  Meter,
  RehearsalReply,
} from '../src/contracts/api';

/*
 * What `yarn club:demo` puts into a club, in Vietnamese. The people are invented. The songs are not: title, artist, recording
 * and length are those of the official videos, looked up in December 2026. Tempos are worked out from the time between two
 * choruses. Marks stand only where the published timing of a song has the length of its video.
 */

/** Of a person below. ADMIN is the real admin of the club, whoever that is. */
export type Key = string;
export const ADMIN = 'admin';
/** What the admin can do in the demo, as long as they have not said it themselves. */
export const ADMIN_PARTS = ['Guitar acoustic', 'Hát bè'];

export interface DemoPerson {
  name: string;
  parts: string[];
  /** Days ago. */
  joined: number;
}
export const PEOPLE: Record<Key, DemoPerson> = {
  chau: { name: 'Tạ Minh Châu', parts: ['Keyboard', 'Hát bè'], joined: 318 },
  long: {
    name: 'Vũ Hoàng Long',
    parts: ['Hát chính', 'Guitar acoustic'],
    joined: 316,
  },
  linh: {
    name: 'Nguyễn Khánh Linh',
    parts: ['Hát chính', 'Hát bè'],
    joined: 309,
  },
  bach: { name: 'Phan Việt Bách', parts: ['Guitar điện'], joined: 301 },
  son: { name: 'Trương Thái Sơn', parts: ['Bass'], joined: 296 },
  dat: { name: 'Cao Tiến Đạt', parts: ['Trống', 'Cajon'], joined: 296 },
  quan: { name: 'Lý Minh Quân', parts: ['Guitar acoustic'], joined: 274 },
  khoa: { name: 'Bùi Đăng Khoa', parts: ['Rap', 'Hát bè'], joined: 262 },
  nam: { name: 'Nguyễn Hải Nam', parts: ['Hát chính'], joined: 255 },
  vinh: { name: 'Lương Quang Vinh', parts: ['Cajon', 'Trống'], joined: 233 },
  ngan: { name: 'Trần Bảo Ngân', parts: ['Hát chính'], joined: 131 },
  vy: { name: 'Lê Tường Vy', parts: ['Hát chính', 'Hát bè'], joined: 129 },
  trang: { name: 'Vương Thùy Trang', parts: ['Keyboard'], joined: 128 },
  tu: {
    name: 'Đặng Anh Tú',
    parts: ['Guitar acoustic', 'Guitar điện'],
    joined: 124,
  },
  hung: { name: 'Ngô Tuấn Hưng', parts: ['Guitar điện'], joined: 121 },
  kien: { name: 'Mai Trung Kiên', parts: ['Bass'], joined: 117 },
  tung: { name: 'Hồ Thanh Tùng', parts: ['Trống'], joined: 116 },
  my: { name: 'Đinh Hà My', parts: ['Violin'], joined: 109 },
  duy: {
    name: 'Hoàng Anh Duy',
    parts: ['Hát chính', 'Hát bè'],
    joined: 72,
  },
  thao: { name: 'Phạm Thanh Thảo', parts: ['Hát bè'], joined: 70 },
  han: { name: 'Đỗ Gia Hân', parts: ['Hát chính'], joined: 41 },
  phuc: { name: 'Trịnh Minh Phúc', parts: ['Rap'], joined: 38 },
  an: { name: 'Phùng Bảo An', parts: ['Bass'], joined: 9 },
  yen: { name: 'Dương Hải Yến', parts: [], joined: 3 },
};
/** They have asked to join and wait for an answer. */
export const ASKING: Record<
  Key,
  Omit<DemoPerson, 'joined'> & { note: string | null; hoursAgo: number }
> = {
  khang: {
    name: 'Lâm Gia Khang',
    parts: ['Trống', 'Cajon'],
    note: 'Bạn của Tiến Đạt, chơi trống được 3 năm',
    hoursAgo: 41,
  },
  mai: {
    name: 'Chu Nhật Mai',
    parts: ['Hát chính'],
    note: null,
    hoursAgo: 6,
  },
};

export interface DemoSong {
  artist: string;
  /** Of the video at YouTube. */
  video: string;
  sec: number;
  sheet?: string;
  /** Key of the recording, where a song sheet names it. */
  recorded?: string;
  tempo?: number;
  meter?: Meter;
  marks?: [atSec: number, label: string][];
}
const CHUAN = 'https://hopamchuan.com/song/';
const VIET = 'https://hopamviet.vn/chord/song/';
export const SONGS = {
  'Đi Để Trở Về': {
    artist: 'Soobin Hoàng Sơn',
    video: 'iy53wPnNCYU',
    sec: 230,
    sheet: `${VIET}di-de-tro-ve/W8IUUWOF.html`,
    recorded: 'G',
    tempo: 96,
    meter: '4/4',
  },
  'Thanh Xuân': {
    artist: 'Da LAB',
    video: 'GgQFO8dL5XQ',
    sec: 241,
    sheet: `${CHUAN}21507/thanh-xuan/`,
    tempo: 90,
    meter: '4/4',
    marks: [
      [0, 'Intro'],
      [39, 'Verse 1'],
      [81, 'Điệp khúc'],
      [102, 'Verse 2'],
      [166, 'Điệp khúc 2'],
      [187, 'Điệp khúc cuối'],
      [209, 'Outro'],
    ],
  },
  'Cho Tôi Lang Thang': {
    artist: 'Ngọt, Đen',
    video: 'gUr4qp6YGLs',
    sec: 259,
    sheet: `${CHUAN}9595/cho-toi-lang-thang/`,
    tempo: 90,
    meter: '4/4',
    marks: [
      [0, 'Điệp khúc'],
      [21, 'Rap 1'],
      [65, 'Điệp khúc 2'],
      [85, 'Rap 2'],
      [129, 'Điệp khúc 3'],
      [148, 'Rap 3'],
      [221, 'Outro'],
    ],
  },
  'Phố Không Em': {
    artist: 'Thái Đinh',
    video: 'i_hdxA_SSyo',
    sec: 287,
    sheet: `${CHUAN}7861/pho-khong-em/`,
    recorded: 'F#',
    tempo: 61,
    meter: '4/4',
    marks: [
      [0, 'Intro'],
      [28, 'Verse 1'],
      [69, 'Pre-chorus'],
      [93, 'Điệp khúc'],
      [122, 'Dạo nhạc'],
      [140, 'Verse 2'],
      [171, 'Điệp khúc 2'],
      [203, 'Điệp khúc cuối'],
      [238, 'Outro'],
    ],
  },
  'Nàng Thơ': {
    artist: 'Hoàng Dũng',
    video: '0SJAzTGh1SE',
    sec: 255,
    sheet: `${CHUAN}37133/nang-tho/`,
    marks: [
      [0, 'Intro'],
      [16, 'Verse 1'],
      [69, 'Điệp khúc'],
      [100, 'Dạo nhạc'],
      [118, 'Verse 2'],
      [148, 'Điệp khúc 2'],
      [194, 'Điệp khúc cuối'],
      [233, 'Outro'],
    ],
  },
  'Đông Kiếm Em': {
    artist: 'Vũ.',
    video: 'NLBTbCfR-Fg',
    sec: 247,
    sheet: `${CHUAN}7347/dong-kiem-em/`,
    recorded: 'D',
    tempo: 90,
    meter: '4/4',
    marks: [
      [0, 'Intro'],
      [17, 'Verse 1'],
      [46, 'Điệp khúc'],
      [123, 'Dạo nhạc'],
      [153, 'Điệp khúc 2'],
      [218, 'Outro'],
    ],
  },
  'Vì Anh Đâu Có Biết': {
    artist: 'Madihu, Vũ.',
    video: '02ODKglDVQs',
    sec: 261,
    sheet: `${CHUAN}56698/vi-anh-dau-co-biet/`,
    tempo: 70,
    meter: '4/4',
    marks: [
      [0, 'Intro'],
      [12, 'Điệp khúc'],
      [40, 'Verse 1'],
      [81, 'Điệp khúc 2'],
      [109, 'Verse 2'],
      [149, 'Điệp khúc 3'],
      [178, 'Dạo nhạc'],
      [194, 'Điệp khúc cuối'],
    ],
  },
  'Có Em': {
    artist: 'Madihu, Low G',
    video: 'DcCISK3sCYg',
    sec: 226,
    tempo: 67,
    meter: '4/4',
    marks: [
      [0, 'Verse 1'],
      [35, 'Điệp khúc'],
      [72, 'Verse 2'],
      [107, 'Điệp khúc 2'],
      [150, 'Verse 3'],
      [193, 'Điệp khúc cuối'],
    ],
  },
  'Mất Kết Nối': {
    artist: 'Dương Domic',
    video: 'lRsaDQtYqAo',
    sec: 208,
    sheet: `${CHUAN}76143/mat-ket-noi/`,
    recorded: 'C',
    tempo: 132,
    meter: '4/4',
    marks: [
      [0, 'Điệp khúc'],
      [31, 'Verse 1'],
      [59, 'Điệp khúc 2'],
      [89, 'Verse 2'],
      [118, 'Điệp khúc 3'],
      [148, 'Bridge'],
      [179, 'Điệp khúc cuối'],
    ],
  },
  'Hai Triệu Năm': {
    artist: 'Đen, Biên',
    video: 'LSMDNL4n0kM',
    sec: 218,
    sheet: `${VIET}hai-trieu-nam/W8IUZFUA.html`,
    tempo: 102,
    meter: '4/4',
    marks: [
      [0, 'Điệp khúc'],
      [18, 'Rap 1'],
      [104, 'Điệp khúc 2'],
      [122, 'Rap 2'],
      [169, 'Điệp khúc cuối'],
    ],
  },
  'Mang Tiền Về Cho Mẹ': {
    artist: 'Đen, Nguyên Thảo',
    video: 'UVbv-PJXm14',
    sec: 402,
    sheet: `${VIET}mang-tien-ve-cho-me/W8IU7ABI.html`,
    recorded: 'Em',
  },
  'Đi Về Nhà': {
    artist: 'Đen, JustaTee',
    video: 'vTJdVE_gjI0',
    sec: 206,
    sheet: `${VIET}di-ve-nha/W8IU7I6F.html`,
    recorded: 'F',
    tempo: 84,
    meter: '4/4',
    marks: [
      [0, 'Điệp khúc'],
      [24, 'Rap 1'],
      [69, 'Điệp khúc 2'],
      [93, 'Rap 2'],
      [138, 'Điệp khúc 3'],
      [172, 'Điệp khúc cuối'],
    ],
  },
  'Chuyện Cũ Bỏ Qua': {
    artist: 'Bích Phương',
    video: 'kDmOOj5Y0DI',
    sec: 211,
    tempo: 125,
    meter: '4/4',
  },
  'Tết Đong Đầy': {
    artist: 'Khoa, Kay Trần, Duck V',
    video: 'gOtfJ151ue4',
    sec: 244,
    sheet: `${CHUAN}24593/tet-dong-day/`,
    recorded: 'A',
    tempo: 120,
    meter: '4/4',
  },
  'Lạ Lùng': {
    artist: 'Vũ.',
    video: 'F5tS5m86bOI',
    sec: 262,
    sheet: `${CHUAN}8889/la-lung`,
    recorded: 'C',
    tempo: 64,
    meter: '4/4',
    marks: [
      [0, 'Intro'],
      [18, 'Verse 1'],
      [56, 'Điệp khúc'],
      [123, 'Dạo nhạc'],
      [146, 'Verse 2'],
      [185, 'Điệp khúc 2'],
      [231, 'Outro'],
    ],
  },
  'Bước Qua Nhau': {
    artist: 'Vũ.',
    video: 'ixdSsW5n2rI',
    sec: 337,
    sheet: `${CHUAN}50867/buoc-qua-nhau/`,
    recorded: 'C#',
  },
  'Em Dạo Này': {
    artist: 'Ngọt',
    video: '-6s_eRHYqVM',
    sec: 253,
    sheet: `${CHUAN}6408/em-dao-nay/`,
    recorded: 'A',
    meter: '3/4',
    marks: [
      [0, 'Verse 1'],
      [79, 'Điệp khúc'],
      [114, 'Verse 2'],
      [134, 'Điệp khúc 2'],
      [164, 'Điệp khúc cuối'],
      [190, 'Outro'],
    ],
  },
  'Lần Cuối': {
    artist: 'Ngọt',
    video: 'kSjj0LlsqnI',
    sec: 222,
    sheet: `${VIET}lan-cuoi/W8IU70I6.html`,
    recorded: 'C',
    marks: [
      [0, 'Verse 1'],
      [48, 'Điệp khúc'],
      [79, 'Verse 2'],
      [115, 'Điệp khúc 2'],
      [185, 'Điệp khúc cuối'],
    ],
  },
  'Tháng Tư Là Lời Nói Dối Của Em': {
    artist: 'Hà Anh Tuấn',
    video: 'UCXao7aTDQM',
    sec: 371,
  },
  'Những Kẻ Mộng Mơ': {
    artist: 'Noo Phước Thịnh',
    video: 'QdXdx9IaakA',
    sec: 369,
  },
  'Trốn Tìm': {
    artist: 'Đen, MTV Band',
    video: 'Ws-QlpSltr8',
    sec: 253,
  },
  'Một Nhà': {
    artist: 'Da LAB',
    video: 'TKlXc3iywoM',
    sec: 186,
    tempo: 94,
    meter: '4/4',
  },
  'Ngày Đầu Tiên': {
    artist: 'Đức Phúc',
    video: 'R6aQJWWWTy4',
    sec: 209,
  },
  'Bài Này Chill Phết': {
    artist: 'Đen, MIN',
    video: 'ddaEtFOsFeM',
    sec: 274,
  },
} satisfies Record<string, DemoSong>;
export type Title = keyof typeof SONGS;

/** Monday of this week is [0, 1], next Saturday week [1, 6]. A rehearsal stays on its weekday whenever this runs. */
export type When = [week: number, weekday: number, from: string, to?: string];
type Cast = Record<string, Key[]>;

export interface DemoRehearsal {
  at: When;
  place: string;
  /** Left out: everybody. */
  songs?: Title[];
  note?: string;
  /** Over: whoever could not come or came late. Ahead: who has answered, all others have not. */
  no?: Key[];
  late?: Record<Key, string>;
  yes?: Key[];
}
export interface DemoShow {
  name: string;
  about: string;
  venue: string;
  cover: Cover;
  at: When;
  planned: When;
  runBy: Key[];
  /** Beside those who are on a song. */
  alsoIn?: Key[];
  sections: Record<
    string,
    { song: Title; tone?: string; to?: string; note?: string; cast: Cast }[]
  >;
  ideas?: { song: Title; by: Key; likes: Key[] }[];
  rehearsals: DemoRehearsal[];
  /** Out of 100: said nothing, learning, nearly there. The others are ready. */
  practised: [number, number, number];
  gear?: {
    by: string;
    things: {
      name: string;
      note?: string;
      isAdded?: boolean;
      atVenue?: boolean;
      bringers?: Record<Key, GearAnswer | null>;
    }[];
  };
  poll?: {
    minutes: number;
    place: string;
    songs: Title[];
    times: { at: When; said: Partial<Record<RehearsalReply, Key[]>> }[];
  };
}

const ROOM = 'Phòng CLB';
const STUDIO = 'Phòng tập có trống';
const HALL = 'Hội trường';

export const SHOWS: DemoShow[] = [
  {
    name: 'Đêm Nhạc Tất Niên',
    about:
      'Đêm nhạc cuối năm âm lịch của câu lạc bộ. Đón khách từ 18:30, diễn khoảng 80 phút, tính cả phần giao lưu.',
    venue: HALL,
    cover: { ink: 'lacquer', motif: 'lotus' },
    at: [3, 6, '19:00'],
    planned: [-4, 2, '20:10'],
    runBy: ['chau', 'long'],
    sections: {
      'Mở màn': [
        {
          song: 'Đi Để Trở Về',
          tone: 'G',
          note: 'Vào thẳng từ tiếng trống, chưa chào khán giả.',
          cast: {
            'Hát chính': ['nam', 'linh'],
            'Hát bè': ['thao', 'vy'],
            'Guitar điện': ['bach'],
            Bass: ['son'],
            Keyboard: ['chau'],
            Trống: ['dat'],
          },
        },
        {
          song: 'Thanh Xuân',
          tone: 'Em',
          note: 'MC chào khán giả sau bài này.',
          cast: {
            'Hát chính': ['long', 'nam'],
            Rap: ['khoa'],
            'Guitar acoustic': ['quan'],
            Bass: ['son'],
            Keyboard: ['chau'],
            Trống: ['dat'],
          },
        },
        {
          song: 'Cho Tôi Lang Thang',
          tone: 'D',
          cast: {
            'Hát chính': ['long'],
            Rap: ['phuc'],
            'Guitar điện': ['bach'],
            Bass: ['son'],
            Trống: ['dat'],
          },
        },
      ],
      'Nhạc mộc': [
        {
          song: 'Phố Không Em',
          tone: 'G',
          note: 'Trong lúc MC nói, dời cajon và hai ghế ra giữa sân khấu.',
          cast: {
            'Hát chính': ['duy'],
            'Guitar acoustic': [ADMIN],
            Violin: ['my'],
            Cajon: ['vinh'],
          },
        },
        {
          song: 'Nàng Thơ',
          tone: 'C',
          to: 'D',
          cast: {
            'Hát chính': ['long'],
            'Guitar acoustic': ['tu'],
            Keyboard: ['trang'],
            Violin: ['my'],
          },
        },
        {
          song: 'Đông Kiếm Em',
          tone: 'G',
          note: 'Lên tông G cho giọng nữ.',
          cast: {
            'Hát chính': ['ngan'],
            'Hát bè': ['vy'],
            'Guitar acoustic': [ADMIN],
            Cajon: ['vinh'],
          },
        },
        {
          song: 'Vì Anh Đâu Có Biết',
          tone: 'C',
          cast: {
            'Hát chính': ['nam', 'vy'],
            'Guitar acoustic': ['quan'],
            Keyboard: ['trang'],
            Cajon: ['vinh'],
          },
        },
      ],
      'Khuấy động': [
        {
          song: 'Có Em',
          cast: {
            'Hát chính': ['han'],
            Rap: ['phuc'],
            'Guitar điện': ['hung'],
            Bass: ['kien'],
            Trống: ['tung'],
          },
        },
        {
          song: 'Mất Kết Nối',
          tone: 'C',
          cast: {
            'Hát chính': ['nam'],
            'Hát bè': ['thao'],
            'Guitar điện': ['hung'],
            Bass: ['kien'],
            Keyboard: ['trang'],
            Trống: ['tung'],
          },
        },
        {
          song: 'Hai Triệu Năm',
          tone: 'C',
          cast: {
            'Hát chính': ['duy'],
            Rap: ['khoa'],
            'Guitar điện': [],
            Bass: ['kien'],
            Trống: ['tung'],
          },
        },
      ],
      'Về nhà ăn Tết': [
        {
          song: 'Mang Tiền Về Cho Mẹ',
          tone: 'Em',
          note: 'Tắt đèn sân khấu ở đoạn đầu, chỉ để một đèn chiếu Linh.',
          cast: {
            'Hát chính': ['linh'],
            Rap: ['khoa'],
            Keyboard: ['chau'],
            Violin: ['my'],
            Bass: ['son'],
            Trống: ['dat'],
          },
        },
        {
          song: 'Đi Về Nhà',
          tone: 'F',
          cast: {
            'Hát chính': ['duy'],
            Rap: ['phuc'],
            'Guitar acoustic': [ADMIN],
            Bass: ['son'],
            Trống: ['dat'],
          },
        },
        {
          song: 'Chuyện Cũ Bỏ Qua',
          tone: 'G',
          cast: {
            'Hát chính': ['ngan', 'vy', 'han'],
            'Guitar điện': ['bach'],
            Bass: ['son'],
            Keyboard: ['chau'],
            Trống: ['dat'],
          },
        },
        {
          song: 'Tết Đong Đầy',
          tone: 'A',
          note: 'Cả câu lạc bộ lên sân khấu ở điệp khúc cuối.',
          cast: {
            'Hát chính': ['linh', 'nam', 'long'],
            Rap: ['khoa', 'phuc'],
            'Hát bè': ['thao', ADMIN],
            'Guitar điện': ['bach'],
            Bass: ['son'],
            Keyboard: ['chau'],
            Trống: ['dat'],
          },
        },
      ],
    },
    ideas: [
      {
        song: 'Một Nhà',
        by: 'quan',
        likes: ['quan', 'linh', 'chau', 'dat', 'thao', 'duy'],
      },
      { song: 'Trốn Tìm', by: 'khoa', likes: ['khoa', 'phuc', 'bach'] },
      { song: 'Ngày Đầu Tiên', by: 'han', likes: ['han', 'ngan'] },
    ],
    rehearsals: [
      {
        at: [-3, 7, '14:00', '16:30'],
        place: ROOM,
        note: 'Chốt danh sách bài và chia phần.',
        no: ['hung'],
        late: { my: '14:30' },
      },
      {
        at: [-2, 3, '19:00', '21:00'],
        place: STUDIO,
        songs: ['Đi Để Trở Về', 'Thanh Xuân', 'Cho Tôi Lang Thang'],
        late: { khoa: '19:20' },
      },
      {
        at: [-2, 7, '14:00', '17:00'],
        place: ROOM,
        songs: ['Phố Không Em', 'Nàng Thơ', 'Đông Kiếm Em'],
        no: ['tu'],
      },
      {
        at: [-1, 3, '19:00', '21:00'],
        place: STUDIO,
        songs: ['Mang Tiền Về Cho Mẹ', 'Chuyện Cũ Bỏ Qua', 'Tết Đong Đầy'],
        no: ['han'],
        late: { bach: '19:30' },
      },
      {
        at: [-1, 7, '14:00', '16:30'],
        place: STUDIO,
        songs: ['Có Em', 'Mất Kết Nối'],
      },
      {
        at: [0, 7, '14:00', '17:00'],
        place: ROOM,
        songs: [
          'Phố Không Em',
          'Đông Kiếm Em',
          'Nàng Thơ',
          'Vì Anh Đâu Có Biết',
        ],
        note: 'Tập kỹ chỗ chuyển bài trong phần nhạc mộc.',
        yes: ['vinh', 'my', 'long', 'ngan', 'trang', 'nam', 'quan'],
        late: { duy: '14:30' },
      },
      {
        at: [1, 3, '19:00', '21:30'],
        place: STUDIO,
        songs: [
          'Đi Để Trở Về',
          'Thanh Xuân',
          'Cho Tôi Lang Thang',
          'Đi Về Nhà',
        ],
        yes: ['dat', 'son', 'chau', 'bach', 'nam', 'long', 'linh', 'phuc'],
        no: ['vy'],
      },
      {
        at: [1, 7, '14:00', '17:00'],
        place: STUDIO,
        songs: ['Mang Tiền Về Cho Mẹ', 'Chuyện Cũ Bỏ Qua', 'Tết Đong Đầy'],
        yes: ['chau', 'dat', 'linh', 'khoa'],
      },
      {
        at: [2, 7, '14:00', '17:30'],
        place: HALL,
        note: 'Chạy cả chương trình một lượt, tính giờ từng phần.',
        yes: ['chau', 'long', 'dat'],
      },
      {
        at: [3, 5, '18:00', '21:30'],
        place: HALL,
        note: 'Tổng duyệt với âm thanh và ánh sáng, mặc trang phục diễn.',
      },
    ],
    practised: [18, 22, 30],
    gear: {
      by: '15:30',
      things: [
        {
          name: 'Keyboard',
          note: 'kèm chân đàn, pedal và nguồn',
          bringers: { chau: 'yes' },
        },
        { name: 'Trống', atVenue: true, note: 'Đạt mang cymbal riêng' },
        { name: 'Bass', bringers: { son: 'yes' } },
        { name: 'Guitar điện', bringers: { bach: 'yes', hung: null } },
        {
          name: 'Guitar acoustic',
          note: 'cây có pickup',
          bringers: { [ADMIN]: null, tu: 'yes' },
        },
        { name: 'Violin', bringers: { my: 'yes' } },
        { name: 'Cajon', bringers: { vinh: 'yes' } },
        {
          name: 'Ampli guitar',
          isAdded: true,
          note: '2 cái',
          bringers: { bach: 'yes' },
        },
        {
          name: 'Dây jack 6 ly',
          isAdded: true,
          note: '8 sợi, trong đó 2 sợi dự phòng',
          bringers: { quan: 'yes' },
        },
        { name: 'Micro và chân micro', isAdded: true, atVenue: true },
        { name: 'Pin 9V', isAdded: true, note: '4 viên cho phơ guitar' },
        { name: 'Băng keo dán dây', isAdded: true },
      ],
    },
    poll: {
      minutes: 120,
      place: STUDIO,
      songs: ['Có Em', 'Mất Kết Nối', 'Hai Triệu Năm'],
      times: [
        {
          at: [2, 2, '19:00'],
          said: {
            yes: ['han', 'hung', 'kien', 'tung', 'trang'],
            late: ['nam'],
            no: ['phuc'],
          },
        },
        {
          at: [2, 4, '19:00'],
          said: {
            yes: ['han', 'hung', 'kien', 'tung', 'phuc', 'nam', 'khoa'],
            late: ['trang'],
          },
        },
        {
          at: [2, 6, '14:00'],
          said: {
            yes: ['kien', 'phuc', 'nam'],
            no: ['tung', 'han', 'hung'],
          },
        },
      ],
    },
  },
  {
    name: 'Acoustic Đầu Năm',
    about:
      'Sáu bài nhạc mộc ngay tại phòng câu lạc bộ, khoảng 40 khán giả. Diễn khoảng 45 phút.',
    venue: ROOM,
    cover: { ink: 'jade', motif: 'moon' },
    at: [1, 6, '19:30'],
    planned: [-3, 4, '21:30'],
    runBy: ['long'],
    sections: {
      'Phần 1': [
        {
          song: 'Lạ Lùng',
          tone: 'C',
          cast: {
            'Hát chính': ['long'],
            'Guitar acoustic': ['quan'],
            Cajon: ['vinh'],
          },
        },
        {
          song: 'Em Dạo Này',
          tone: 'A',
          cast: {
            'Hát chính': ['vy'],
            'Guitar acoustic': [ADMIN],
            Cajon: ['vinh'],
          },
        },
        {
          song: 'Tháng Tư Là Lời Nói Dối Của Em',
          tone: 'Em',
          cast: {
            'Hát chính': ['linh'],
            Keyboard: ['trang'],
            Violin: ['my'],
          },
        },
      ],
      'Phần 2': [
        {
          song: 'Bước Qua Nhau',
          tone: 'C',
          cast: { 'Hát chính': ['ngan'], 'Guitar acoustic': ['tu'] },
        },
        {
          song: 'Lần Cuối',
          tone: 'C',
          cast: {
            'Hát chính': ['duy'],
            'Hát bè': ['thao', ADMIN],
            'Guitar acoustic': ['quan'],
            Cajon: ['vinh'],
          },
        },
        {
          song: 'Những Kẻ Mộng Mơ',
          tone: 'D',
          note: 'Bài cuối, mời khán giả hát cùng.',
          cast: {
            'Hát chính': ['linh', 'long'],
            'Guitar acoustic': ['tu'],
            Keyboard: ['trang'],
            Violin: ['my'],
          },
        },
      ],
    },
    ideas: [{ song: 'Nàng Thơ', by: 'my', likes: ['my', 'long', 'trang'] }],
    rehearsals: [
      {
        at: [-1, 2, '19:30', '21:00'],
        place: ROOM,
        songs: ['Lạ Lùng', 'Em Dạo Này', 'Lần Cuối'],
      },
      {
        at: [-1, 6, '15:00', '17:00'],
        place: ROOM,
        songs: [
          'Tháng Tư Là Lời Nói Dối Của Em',
          'Bước Qua Nhau',
          'Những Kẻ Mộng Mơ',
        ],
        late: { ngan: '15:20' },
      },
      {
        at: [0, 6, '15:00', '17:00'],
        place: ROOM,
        songs: ['Lạ Lùng', 'Em Dạo Này', 'Lần Cuối'],
        yes: ['long', 'quan', 'vinh', 'vy', 'thao'],
        late: { duy: '15:30' },
      },
      {
        at: [1, 5, '19:00', '21:00'],
        place: ROOM,
        note: 'Chạy thử cả sáu bài, kê ghế khán giả sau khi tập.',
        yes: ['long', 'vinh', 'tu', 'my'],
      },
    ],
    practised: [6, 8, 32],
    gear: {
      by: '18:00',
      things: [
        { name: 'Keyboard', bringers: { trang: 'yes' } },
        { name: 'Cajon', atVenue: true },
        {
          name: 'Guitar acoustic',
          bringers: { quan: 'yes', tu: 'yes', [ADMIN]: null },
        },
        { name: 'Violin', bringers: { my: 'yes' } },
        {
          name: 'Loa kéo và 3 micro',
          isAdded: true,
          bringers: { vinh: 'yes' },
        },
        {
          name: 'Dây đèn trang trí',
          isAdded: true,
          bringers: { thao: null },
        },
      ],
    },
  },
  {
    name: 'Acoustic Cuối Thu',
    about: 'Năm bài nhạc mộc cho một tối thứ Bảy cuối thu.',
    venue: ROOM,
    cover: { ink: 'turmeric', motif: 'window' },
    at: [-6, 6, '19:30'],
    planned: [-11, 1, '20:40'],
    runBy: ['long'],
    sections: {
      'Phần 1': [
        {
          song: 'Phố Không Em',
          tone: 'G',
          cast: { 'Hát chính': ['long'], 'Guitar acoustic': ['quan'] },
        },
        {
          song: 'Em Dạo Này',
          tone: 'A',
          cast: {
            'Hát chính': ['ngan'],
            'Guitar acoustic': ['tu'],
            Cajon: ['vinh'],
          },
        },
        {
          song: 'Đông Kiếm Em',
          tone: 'D',
          cast: {
            'Hát chính': ['nam'],
            'Guitar acoustic': ['quan'],
            Violin: ['my'],
          },
        },
        {
          song: 'Lần Cuối',
          tone: 'C',
          cast: {
            'Hát chính': ['vy'],
            'Guitar acoustic': ['tu'],
            Cajon: ['vinh'],
          },
        },
        {
          song: 'Nàng Thơ',
          tone: 'C',
          cast: { 'Hát chính': ['long'], Keyboard: ['trang'], Violin: ['my'] },
        },
      ],
    },
    rehearsals: [
      {
        at: [-9, 7, '15:00', '17:00'],
        place: ROOM,
        songs: ['Phố Không Em', 'Em Dạo Này'],
      },
      {
        at: [-8, 7, '15:00', '17:00'],
        place: ROOM,
        songs: ['Đông Kiếm Em', 'Lần Cuối', 'Nàng Thơ'],
        no: ['nam'],
      },
      {
        at: [-7, 7, '15:00', '17:00'],
        place: ROOM,
        songs: ['Phố Không Em', 'Đông Kiếm Em', 'Nàng Thơ'],
        late: { my: '15:20' },
      },
      { at: [-6, 5, '19:00', '21:00'], place: ROOM, no: ['trang'] },
    ],
    practised: [6, 0, 10],
  },
  {
    name: 'Chào Thành Viên Mới',
    about: 'Buổi diễn đầu tiên có các bạn mới vào câu lạc bộ mùa thu.',
    venue: HALL,
    cover: { ink: 'indigo', motif: 'birds' },
    at: [-12, 6, '18:30'],
    planned: [-18, 3, '19:15'],
    runBy: ['chau'],
    sections: {
      'Mở màn': [
        {
          song: 'Cho Tôi Lang Thang',
          tone: 'D',
          cast: {
            'Hát chính': ['long'],
            Rap: ['khoa'],
            'Guitar điện': ['bach'],
            Bass: ['son'],
            Trống: ['dat'],
          },
        },
        {
          song: 'Có Em',
          tone: 'C',
          cast: {
            'Hát chính': ['ngan'],
            Rap: ['khoa'],
            'Guitar điện': ['hung'],
            Bass: ['kien'],
            Trống: ['tung'],
          },
        },
        {
          song: 'Ngày Đầu Tiên',
          tone: 'G',
          cast: {
            'Hát chính': ['nam'],
            Keyboard: ['trang'],
            Bass: ['kien'],
            Trống: ['tung'],
          },
        },
      ],
      'Sân khấu chính': [
        {
          song: 'Bước Qua Nhau',
          tone: 'C',
          cast: {
            'Hát chính': ['long'],
            'Guitar acoustic': ['tu'],
            Keyboard: ['chau'],
          },
        },
        {
          song: 'Bài Này Chill Phết',
          tone: 'C',
          cast: {
            'Hát chính': ['vy'],
            Rap: ['khoa'],
            'Guitar điện': ['bach'],
            Bass: ['son'],
            Trống: ['dat'],
          },
        },
        {
          song: 'Thanh Xuân',
          tone: 'Em',
          cast: {
            'Hát chính': ['linh', 'nam'],
            'Guitar acoustic': ['quan'],
            Bass: ['son'],
            Keyboard: ['chau'],
            Trống: ['dat'],
          },
        },
      ],
    },
    rehearsals: [
      {
        at: [-16, 7, '14:00', '17:00'],
        place: STUDIO,
        songs: ['Cho Tôi Lang Thang', 'Thanh Xuân'],
        late: { linh: '14:20' },
      },
      {
        at: [-15, 7, '14:00', '17:00'],
        place: STUDIO,
        songs: ['Có Em', 'Ngày Đầu Tiên'],
        no: ['hung'],
      },
      {
        at: [-14, 7, '14:00', '17:00'],
        place: STUDIO,
        songs: ['Bước Qua Nhau', 'Bài Này Chill Phết', 'Thanh Xuân'],
      },
      {
        at: [-13, 7, '14:00', '17:30'],
        place: HALL,
        note: 'Chạy cả chương trình.',
        no: ['kien'],
        late: { vy: '14:45' },
      },
    ],
    practised: [8, 0, 12],
  },
  {
    name: 'Chào Hè',
    about: 'Đêm nhạc ngoài trời trước khi nghỉ hè.',
    venue: 'Sân trước nhà văn hóa',
    cover: { ink: 'leaf', motif: 'waves' },
    at: [-27, 6, '19:00'],
    planned: [-33, 2, '20:00'],
    runBy: ['chau'],
    sections: {
      'Phần 1': [
        {
          song: 'Đi Để Trở Về',
          tone: 'G',
          cast: {
            'Hát chính': ['nam'],
            'Guitar điện': ['bach'],
            Bass: ['son'],
            Trống: ['dat'],
          },
        },
        {
          song: 'Lạ Lùng',
          tone: 'C',
          cast: {
            'Hát chính': ['long'],
            'Guitar acoustic': ['quan'],
            Cajon: ['vinh'],
          },
        },
        {
          song: 'Trốn Tìm',
          tone: 'C',
          cast: {
            'Hát chính': ['nam'],
            Rap: ['khoa'],
            Keyboard: ['chau'],
            Bass: ['son'],
            Trống: ['dat'],
          },
        },
        {
          song: 'Một Nhà',
          tone: 'G',
          cast: {
            'Hát chính': ['linh', 'long'],
            Rap: ['khoa'],
            'Guitar acoustic': ['quan'],
            Cajon: ['vinh'],
          },
        },
      ],
    },
    rehearsals: [
      {
        at: [-31, 7, '15:00', '17:00'],
        place: ROOM,
        songs: ['Đi Để Trở Về', 'Lạ Lùng'],
      },
      {
        at: [-30, 7, '15:00', '17:00'],
        place: ROOM,
        songs: ['Trốn Tìm', 'Một Nhà'],
        late: { khoa: '15:30' },
      },
      { at: [-28, 7, '15:00', '18:00'], place: STUDIO, no: ['quan'] },
    ],
    practised: [10, 0, 10],
  },
];
