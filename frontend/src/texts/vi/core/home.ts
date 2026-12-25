import type { CoreTexts } from "@/texts/en/core"
import { say } from "@/texts/say"
import { shows } from "@/texts/vi/core/shows"
import {
  all,
  atStart,
  count,
  countdown,
  countdownInside,
  date,
  dayInside,
  of,
  weekday,
} from "@/texts/vi/words"

const mine = (songs: number) =>
  songs > 0 ? shows.mine.songs(songs) : shows.mine.noSongs

export const home: CoreTexts["home"] = {
  yourShows: "chương trình của bạn",

  rehearsal: {
    now: "Buổi tập đang diễn ra",
    startsIn: (minutes) => `Buổi tập tới, ${count(minutes, "phút")} nữa`,
    soon: ({ ahead }) => `Buổi tập tới, ${ahead}`,
    next: ({ days }) => `Buổi tập tới, ${countdownInside(days)}`,
    // With large text the two words of the weekday need a line each.
    title: ({ day, time }) =>
      `${weekday(day.weekday).replace("\u00a0", " ")} ${time}`,
    // The weekday is right above, in the largest type of the page.
    until: ({ day, time }) => `Ngày ${date(day)}, tập đến ${time}`,
    wholeCast: ({ show }) => say`${show}, tập cả chương trình`,
    yourSongs: ({ songs, time }) =>
      say`Bạn tập ${count(songs, "bài")}, khoảng ${time}`,
  },

  show: {
    today: "Hôm nay diễn",
    next: ({ days }) => `Buổi diễn tới, ${countdownInside(days)}`,
    // "Sắp tới": there may have been rehearsals before.
    noRehearsalForYou: ({ songs }) =>
      songs > 0
        ? `${mine(songs)}. Sắp tới bạn chưa có buổi tập nào.`
        : "Sắp tới bạn chưa có bài hay buổi tập nào.",
    noRehearsal: ({ songs }) => `${mine(songs)}. Sắp tới chưa có buổi tập nào.`,
    rehearsalForOthers: ({ songs, day, time }) =>
      `${mine(songs)}. Buổi tập tới là ${dayInside(day)}, ${time}. Buổi này không có bài của bạn.`,
  },

  last: {
    title: ({ days }) => `Buổi diễn gần nhất, ${countdownInside(days)}`,
    songs: ({ songs, mine }) =>
      mine > 0 ? say`Bạn diễn ${of(mine, songs, "bài")}` : count(songs, "bài"),
    yourSongs: "Bài bạn đã diễn",
    pictures: "Xem ảnh",
    sort: "Lọc ảnh",
  },
  whatsNext: {
    title: "Tiếp theo",
    forAdmin:
      "Chưa có chương trình nào sắp tới. Tạo chương trình rồi mới chọn bài, thêm người và xếp lịch tập được.",
    forMember:
      "Bạn chưa có chương trình nào sắp tới. Khi người phụ trách thêm bạn vào, bài hát và lịch tập sẽ hiện ở đây.",
  },
  noShows: {
    title: "Chưa có chương trình nào",
    why: "Tạo chương trình đầu tiên, rồi chọn bài, thêm người và xếp lịch tập.",
    notInOne: "Bạn chưa tham gia chương trình nào",
    notInOneWhy:
      "Khi người phụ trách thêm bạn vào chương trình, bài hát và lịch tập sẽ hiện ở đây. Họ dựa vào giọng hát, nhạc cụ và giờ rảnh của bạn.",
  },

  songs: {
    title: "Bài của bạn",
    forRehearsal: "Bài cho buổi tập này",
    others: "Bài khác của bạn",
    none: ({ inCharge }) =>
      `Bạn chưa có bài nào. ${inCharge ? "Phân công ở mục Setlist của chương trình." : "Người phụ trách sẽ phân công."}`,
  },

  choosing: {
    of: ({ show, name }) => `${show}: ${name}`,
    answered: "Bạn đã trả lời. Đổi được cho đến khi chốt giờ.",
    answer: "Trả lời",
  },

  gear: {
    title: "Đồ cần mang",
    show: ({ show, day, time, venue, by }) =>
      by
        ? say`${show}, ${dayInside(day)}, mang đến ${venue ? `${venue} ` : ""}trước ${by.time}${by.day ? `, ${dayInside(by.day)}` : ""}`
        : say`${show}, ${dayInside(day)}, diễn lúc ${time}`,
    bring: ({ things, venue, time, days }) => {
      const what = `mang ${all(things)}${venue ? ` đến ${venue}` : ""}`
      if (days === null) return `${atStart(what)}.`
      return `${countdown(days)} ${what}${time ? ` trước ${time}` : ""}.`
    },
    list: "Xem danh sách",
    later: ({ show, day, things }) =>
      `${show}, ${dayInside(day)}: ${things.join(", ")}`,
  },

  needsTitle: (_shows) => "Việc cần làm",
  moreInClub: (more) => `Xem thêm ${count(more, "việc")} ở mục Câu lạc bộ`,

  later: {
    title: "Các buổi tiếp theo",
    none: "Bạn chưa có buổi tập nào khác.",
    sameTime: ({ show }) => `Trùng giờ với buổi tập ${show}.`,
    noFreeTime:
      "Bạn chưa điền giờ rảnh cho 2 tuần tới, nên lịch tập dễ trùng lúc bạn bận.",
  },
  shows: "Chương trình của bạn",
}
