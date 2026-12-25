import type { ClubStatsDto, StatsPartDto } from "@/contracts/api"
import { FREE_HOURS } from "@/contracts/constants"
import { addDaysYmd } from "@/contracts/logic"

const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
/** Every weekday and hour, as the server sends them. */
export const freeCells = (people: (weekday: number, hour: number) => number) =>
  [1, 2, 3, 4, 5, 6, 7].flatMap((weekday) =>
    HOURS.map((hour) => ({ weekday, hour, people: people(weekday, hour) }))
  )
const isUsual = (hour: number) =>
  hour >= FREE_HOURS.from && hour < FREE_HOURS.to

export const part = (
  name: string,
  songs: number,
  open: number,
  people: number,
  chose = people
): StatsPartDto => ({
  name,
  songs,
  open,
  openIn: open > 0 ? "s1" : null,
  people,
  chose,
})

/** Mondays from 2 November to 21 December 2026. */
const MONDAYS = Array.from({ length: 8 }, (_, i) =>
  addDaysYmd("2026-11-02", 7 * i)
)

/** An ordinary club in the middle of its term. */
export const stats: ClubStatsDto = {
  scope: "club",
  range: "weeks",
  members: 24,
  readiness: [
    {
      spaceId: "s1",
      name: "Tình Ca Đêm Đông",
      eventAt: "2027-01-04T12:30:00.000Z",
      ready: 12,
      nearly: 8,
      learning: 6,
      unsaid: 4,
    },
    {
      spaceId: "s2",
      name: "Acoustic Night",
      eventAt: "2027-01-30T12:30:00.000Z",
      ready: 1,
      nearly: 6,
      learning: 11,
      unsaid: 9,
    },
  ],
  freeTime: {
    people: 24,
    marked: 18,
    cells: freeCells((weekday, hour) => {
      if (!isUsual(hour)) return 0
      const evening = Math.max(0, 6 - Math.abs(hour - 19) * 2)
      const weekend = weekday >= 6 ? 5 : 0
      const friday = weekday === 5 && hour >= 17 ? 7 : 0
      return Math.min(18, evening + weekend + friday + (hour % 3 ? 0 : 0.5))
    }),
    best: {
      weekday: 5,
      fromHour: 19,
      toHour: 21,
      people: 11,
      next: [
        { startsAt: "2026-12-25T12:00:00.000Z", people: 11, booked: 0 },
        { startsAt: "2027-01-01T12:00:00.000Z", people: 11, booked: 0 },
      ],
    },
  },
  parts: [
    part("Vocals", 14, 0, 16),
    part("Backing vocals", 6, 2, 9, 3),
    part("Rap", 0, 0, 2),
    part("Acoustic guitar", 9, 1, 7),
    part("Bass", 7, 2, 3),
    part("Drums", 8, 3, 1),
    part("Keyboard", 8, 0, 4),
    part("Violin", 2, 0, 0),
  ],
  load: [
    ["Nguyễn Hoàng Phương Linh", 9, 2],
    ["Minh An", 7, 2],
    ["Chu Lê Đức Anh", 6, 1],
    ["Trần Bảo Ngọc", 5, 2],
    ["Lê Quang Huy", 4, 1],
    ["Phạm Thảo My", 4, 1],
    ["Đỗ Gia Bảo", 3, 1],
    ["Vũ Khánh Vy", 3, 1],
    ["Hồ Nhật Nam", 2, 1],
    ["Bùi Thanh Hà", 2, 1],
    ["Ngô Đức Minh", 1, 1],
  ].map(([name, songs, shows], i) => ({
    memberId: `m${i}`,
    name: name as string,
    avatarUrl: null,
    songs: songs as number,
    shows: ["s1", "s2"].slice(0, shows as number),
  })),
  withoutSong: 13,
  rehearsals: [
    [1, 8, 1, 2, 3],
    [2, 15, 2, 3, 8],
    [0, 0, 0, 0, 0],
    [2, 18, 0, 4, 4],
    [3, 24, 4, 5, 6],
    [2, 19, 1, 2, 5],
    [3, 29, 3, 4, 3],
    [1, 7, 1, 0, 2],
  ].map(([rehearsals, yes, late, no, silent], i) => ({
    from: MONDAYS[i],
    rehearsals,
    yes,
    late,
    no,
    silent,
  })),
  joined: [2, 5, 0, 1, 0, 3, 1, 0].map((joined, i, all) => ({
    from: MONDAYS[i],
    joined,
    total: 12 + all.slice(0, i + 1).reduce((a, b) => a + b, 0),
  })),
  ai: {
    bins: [12, 31, 8, 24, 40, 18, 27, 9].map((messages, i) => ({
      from: MONDAYS[i],
      messages,
    })),
    people: 9,
    monthShare: 0.12,
  },
}
