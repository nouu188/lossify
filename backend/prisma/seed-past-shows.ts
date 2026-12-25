import type { RehearsalSpec, ShowSpec, SongSpec } from './seed';
import { demo } from './seed-texts';
import type { Part } from './seed-texts';

type At = (days: number, hm: string) => Date;

/** `answered`: everybody was new to answering in the app at first. */
const evenings = (
  at: At,
  location: string,
  answered: number,
  plan: Record<number, string[] | 'everyone'>,
): RehearsalSpec[] =>
  Object.entries(plan).map(([daysAgo, songs]) => ({
    startsAt: at(-Number(daysAgo), '19:00'),
    endsAt: at(-Number(daysAgo), songs === 'everyone' ? '22:00' : '21:00'),
    location,
    songTitles: songs === 'everyone' ? [] : songs,
    fullCast: songs === 'everyone',
    answered,
  }));

/**
 * The shows the club did before the ones in seed.ts, so that a year of charts and history has something to tell.
 * They play songs of the newer shows (`played`) with other people.
 */
export function pastShows(at: At, played: SongSpec[]): ShowSpec[] {
  const song = (
    title: string,
    proposer: string,
    daysAgo: number,
    ...parts: Part[]
  ): SongSpec => {
    const spec = played.find((s) => s.title === title);
    if (!spec) throw new Error(`past song is not in a newer show: ${title}`);
    return {
      ...spec,
      proposer,
      daysAgo,
      parts: parts.map((name) => ({ name })),
    };
  };
  const firstEight = ['m01', 'm02', 'm03', 'm04', 'm05', 'm06', 'm07', 'm08'];

  return [
    {
      name: 'Đêm Đầu Tiên',
      description: demo.firstNight.description,
      venue: demo.clubRoom,
      cover: { ink: 'indigo', motif: 'lamp' },
      createdAt: at(-275, '20:30'),
      eventAt: at(-232, '19:30'),
      admins: ['president'],
      members: firstEight,
      sections: [
        {
          name: demo.firstNight.section,
          songs: [
            song('Phố Không Em', 'm01', 272, 'Vocals', 'Electric guitar'),
            song('Thanh Xuân', 'm02', 270, 'Vocals', 'Acoustic guitar'),
            song('Lạ Lùng', 'm03', 268, 'Vocals', 'Bass', 'Cajon'),
            song('Tình Cờ', 'president', 265, 'Vocals', 'Keyboard'),
          ],
        },
      ],
      ideas: [],
      practised: [20, 5, 20],
      rehearsals: evenings(at, demo.clubRoom, 0.5, {
        261: ['Phố Không Em', 'Thanh Xuân'],
        254: ['Lạ Lùng', 'Tình Cờ'],
        247: ['Phố Không Em', 'Thanh Xuân', 'Lạ Lùng'],
        240: ['Tình Cờ', 'Lạ Lùng'],
        234: 'everyone',
      }),
    },
    {
      name: 'Sân Khấu Nhỏ',
      description: demo.smallStage.description,
      venue: demo.library,
      cover: { ink: 'leaf', motif: 'window' },
      createdAt: at(-182, '19:48'),
      eventAt: at(-141, '20:00'),
      admins: ['president', 'coordinator'],
      members: firstEight,
      sections: [
        {
          name: demo.smallStage.sections[0],
          songs: [
            song('Có Em', 'coordinator', 179, 'Vocals', 'Acoustic guitar'),
            song('Nàng Thơ', 'm04', 178, 'Vocals', 'Keyboard'),
            song('Quá Lâu', 'm05', 176, 'Vocals', 'Cajon'),
          ],
        },
        {
          name: demo.smallStage.sections[1],
          songs: [
            song('Đi Để Trở Về', 'm06', 175, 'Vocals', 'Acoustic guitar'),
            song('Bước Qua Nhau', 'm07', 172, 'Vocals', 'Backing vocals'),
            song('Ngày Đầu Tiên', 'm08', 170, 'Vocals', 'Bass', 'Keyboard'),
          ],
        },
      ],
      ideas: [],
      practised: [12, 3, 20],
      rehearsals: evenings(at, demo.clubRoom, 0.65, {
        169: ['Có Em', 'Nàng Thơ'],
        165: ['Quá Lâu', 'Đi Để Trở Về'],
        162: ['Bước Qua Nhau', 'Ngày Đầu Tiên'],
        155: ['Có Em', 'Nàng Thơ', 'Quá Lâu'],
        148: ['Đi Để Trở Về', 'Bước Qua Nhau', 'Ngày Đầu Tiên'],
        143: 'everyone',
      }),
    },
    {
      name: 'Hẹn Gặp Lại',
      description: demo.seeYou.description,
      venue: demo.yard,
      cover: { ink: 'plum', motif: 'boat' },
      createdAt: at(-95, '18:55'),
      eventAt: at(-49, '19:00'),
      admins: ['president', 'coordinator'],
      members: ['m02', 'm03', 'm04', 'm06', 'm07', 'm08', 'm10', 'm11'],
      sections: [
        {
          name: demo.seeYou.section,
          songs: [
            song('Tháng Tư Là Lời Nói Dối Của Em', 'm02', 92, 'Vocals'),
            song('Để Em Rời Xa', 'm03', 90, 'Vocals', 'Acoustic guitar'),
            song('Mất Kết Nối', 'm10', 88, 'Vocals', 'Electric guitar'),
            song('Giữ Lấy Làm Gì', 'm11', 85, 'Vocals', 'Drums', 'Bass'),
            song('Phố Không Em', 'coordinator', 84, 'Vocals', 'Keyboard'),
          ],
        },
      ],
      ideas: [],
      practised: [8, 2, 15],
      rehearsals: evenings(at, demo.studio, 0.75, {
        81: ['Tháng Tư Là Lời Nói Dối Của Em', 'Để Em Rời Xa'],
        75: ['Mất Kết Nối', 'Giữ Lấy Làm Gì'],
        68: ['Phố Không Em', 'Để Em Rời Xa'],
        61: ['Mất Kết Nối', 'Giữ Lấy Làm Gì', 'Phố Không Em'],
        54: ['Tháng Tư Là Lời Nói Dối Của Em', 'Để Em Rời Xa', 'Mất Kết Nối'],
        51: 'everyone',
      }),
    },
  ];
}
