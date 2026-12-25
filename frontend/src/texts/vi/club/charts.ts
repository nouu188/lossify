import type { InsightScope } from "@/contracts/api"
import { say } from "@/texts/say"
import type { ClubTexts } from "@/texts/en/club"
import type { Period } from "@/texts/en/club/charts"
import {
  ahead,
  all,
  atStart,
  count,
  countdownInside,
  date,
  day,
  dayInside,
  dayShort,
  first as firstOf,
  of,
  span,
  weekday,
} from "@/texts/vi/words"

const people = (n: number) => count(n, "người")
const members = (n: number) => count(n, "thành viên")
const songs = (n: number) => count(n, "bài")
const times = (n: number) => count(n, "lần")

/** The last bar is the running week or month, so one bar alone is this one. */
const periodInside = ({ range, bins }: Period) => {
  const unit = range === "weeks" ? "tuần" : "tháng"
  return bins === 1 ? `${unit} này` : `${count(bins, unit)} qua`
}
const periodOf = (period: Period) => atStart(periodInside(period))

const upcoming = (scope: InsightScope) =>
  scope === "shows"
    ? "các chương trình sắp tới mà bạn phụ trách"
    : "các chương trình sắp tới"
/** Behind people: whom the numbers are about, when it is not the whole club. */
const inYourShows = (scope: InsightScope) =>
  scope === "shows" ? " trong các chương trình bạn phụ trách" : ""
/** "8 tuần qua có 3 buổi tập" */
const rehearsalsIn = (period: Period, scope: InsightScope, n: number) => {
  const amount =
    n === 0 ? "không có buổi tập nào" : `có ${count(n, "buổi tập")}`
  return scope === "shows"
    ? `${periodOf(period)}, các chương trình bạn phụ trách ${amount}`
    : `${periodOf(period)} ${amount}`
}

export const charts: ClubTexts["charts"] = {
  what: "thống kê",
  rightNow: "Hiện tại",
  overTime: "Theo thời gian",
  howFar: "Khoảng thời gian",
  weeks: (n) => count(n, "tuần"),
  months: (n) => count(n, "tháng"),
  bars: {
    weeks:
      "Mỗi cột là một tuần, tính từ thứ Hai. Cột kẻ sọc là tuần này, tính đến hôm nay.",
    months: "Mỗi cột là một tháng. Cột kẻ sọc là tháng này, tính đến hôm nay.",
  },
  whatPeriod: (period) => `thống kê ${periodInside(period)}`,

  nothingAhead: {
    newClub: "Chưa có gì để thống kê",
    noShow: "Bạn chưa phụ trách chương trình nào sắp tới",
    seeShows: "Mở Chương trình",
    showNeeds: ({ show, need }) => say`${show}: ${need}`,
    why: "Thống kê ở đây tính theo setlist và phân công của các chương trình sắp tới.",
  },

  ready: {
    questionOne: "Mọi người thuộc bài đến đâu?",
    questionEach: "Mọi người thuộc bài đến đâu?",
    headline: ({ ready, total }) =>
      ready === 0
        ? "Chưa có người nào thuộc bài"
        : say`Đã thuộc ${of(ready, total)}`,
    everybody: "Tất cả đã thuộc",
    nobodySaid: "Chưa có câu trả lời nào",
    text: ({ show, days, unsaid }) =>
      `${show}, ${countdownInside(days)} diễn.${unsaid === 0 ? "" : ` Chưa trả lời: ${unsaid}.`}`,
    textNobodySaid: ({ show, days }) =>
      `${show}, ${countdownInside(days)} diễn. Mỗi người tự trả lời trên trang của từng bài.`,
    note: "Ai có 3 bài thì được tính 3 lần.",
    nobodyOnSongs: ({ scope }) =>
      `Chưa ai có bài trong ${upcoming(scope)}. Khi mọi người có bài, ở đây sẽ cho biết họ thuộc đến đâu.`,
    openShows: "Mở Chương trình",
    legend: {
      ready: "đã thuộc",
      nearly: "gần thuộc",
      learning: "đang tập",
      unsaid: "chưa trả lời",
    },
    whatPeopleSay: "Câu trả lời của mọi người",
    together: (shows) => `Cả ${count(shows, "chương trình")}`,
    allShows: (shows) => `Xem cả ${count(shows, "chương trình")}`,
    caption: "Mọi người thuộc bài đến đâu, theo từng chương trình",
    head: {
      show: "Chương trình",
      ready: "Đã thuộc",
      nearly: "Gần thuộc",
      learning: "Đang tập",
      unsaid: "Chưa trả lời",
    },
    showOn: ({ show, day: d }) => `${show}, ${dayShort(d)}`,
  },

  free: {
    question: "Mọi người rảnh lúc nào?",
    headline: ({ weekday: n, from, to }) => `${weekday(n)}, ${from}–${to}`,
    text: ({ next, members: whole, scope }) => {
      // Somebody alone in a new club: nothing to compare yet.
      if (whole === 1) return `Mới có giờ rảnh của ${people(1)}.`
      const outOf = `trong tổng số ${people(whole)}${scope === "shows" ? " ở các chương trình bạn phụ trách" : ""}`
      const [first, second] = next[0].people > 0 ? next : next.toReversed()
      const on = dayInside(first.day)
      const free = () => {
        if (first.people === second.people)
          return first.people === whole
            ? `Cả ${people(whole)} đều rảnh ${on} và ${dayInside(second.day)}.`
            : `Cả ${on} lẫn ${dayInside(second.day)} đều có ${people(first.people)} rảnh, ${outOf}.`
        const some = `${people(first.people)} rảnh ${on}`
        return second.people === 0
          ? `${some}, ${outOf}. ${day(second.day)} không ai rảnh.`
          : `${some}, ${people(second.people)} rảnh ${dayInside(second.day)}, ${outOf}.`
      }
      const booked = next.filter((time) => time.booked > 0)
      return [
        free(),
        `Đây là khung ${count(2, "tiếng")} nhiều người rảnh nhất.`,
        booked.length === next.length
          ? "Cả 2 ngày đều đã có buổi tập vào giờ này."
          : booked.length > 0 &&
            `${day(booked[0].day)} đã có ${count(booked[0].booked, "buổi tập")} vào giờ này.`,
      ]
        .filter(Boolean)
        .join(" ")
    },
    note: (missing) => `${people(missing)} chưa điền giờ rảnh, tạm coi là bận.`,
    nobodyMarked: ({ scope, days }) =>
      `Chưa ai${inYourShows(scope)} điền giờ rảnh cho ${ahead(days)}.`,
    neverTwoHours: ({ scope, days, from, to }) =>
      `${atStart(ahead(days))}, không ai${inYourShows(scope)} rảnh trọn ${count(2, "tiếng")} liền trong khoảng ${from}–${to}. Ở đây tính theo giờ tròn, ví dụ 19:00–21:00.`,
    planFor: ({ show }) => `Cho ${show}`,
    tableTitle: (days) =>
      `Số người rảnh trọn từng giờ, trung bình trong ${ahead(days)}`,
    hour: "Giờ",
    weekday: (n) => (n === 0 ? "CN" : `T${n + 1}`),
    nobodyFree: ({ from, to }) => `Từ ${from} đến ${to} không ai rảnh`,
    bestTime: ", giờ nhiều người rảnh nhất",
  },

  parts: {
    question: "Đang thiếu vị trí nào?",
    everyPart: "Vị trí nào cũng có người",
    everyPartText: ({ scope }) => `Tính trong setlist của ${upcoming(scope)}.`,
    noParts: ({ scope }) =>
      `Chưa bài nào trong ${upcoming(scope)} có danh sách vị trí.`,
    choose: ({ part, open }) => `${part}: ${songs(open)} chưa có người`,
    chooseText: ({ people: n, others }) =>
      [
        `${people(n)} có thể nhận, bạn chỉ cần chọn.`,
        others.length > 0 &&
          `${firstOf(others, 3, "vị trí")} cũng có bài chưa có người.`,
      ]
        .filter(Boolean)
        .join(" "),
    short: (parts) => `Thiếu người: ${firstOf(parts, 3, "vị trí")}`,
    shortText: ({ part, songs: needed, open, people: n }) => {
      const who =
        n === 0 ? "chưa ai cho biết là có thể nhận" : `${people(n)} có thể nhận`
      const nobodyOn = () => {
        if (open < needed) return `${songs(open)} chưa có người nhận.`
        return needed === 1
          ? "Bài này chưa có người nhận."
          : "Chưa bài nào có người nhận."
      }
      return `${songs(needed)} cần ${part}, ${who}. ${nobodyOn()}`
    },
    shortNote: (songsEach) =>
      `Vị trí được tính là thiếu người khi chia đều ra mỗi người phải nhận hơn ${songs(songsEach)}.`,
    fitsNote:
      "Người chọn vị trí gần giống cũng được tính, ví dụ người hát chính có thể nhận hát bè.",
    findPeople: "Tìm người",
    legendTitle: "Số bài cần và số người có thể nhận",
    legend: {
      songs: "bài cần vị trí này",
      open: "chưa có người",
      chose: "người chọn vị trí này",
      fits: "người khác có thể nhận",
    },
    list: "Các vị trí, vị trí thiếu người đứng trước",
    status: ({ short, open, songs: needed }) => {
      const missing = () => {
        if (open < needed) return `${songs(open)} chưa có người`
        return needed === 1 ? "chưa có người" : "chưa bài nào có người"
      }
      return short ? `Thiếu người, ${missing()}` : atStart(missing())
    },
    nobodyCan: "Chưa có ai",
    allParts: (parts) => `Xem cả ${count(parts, "vị trí")}`,
    caption: "Số bài cần từng vị trí và số người có thể nhận",
    head: {
      part: "Vị trí",
      songs: "Bài cần",
      open: "Bài chưa có người",
      people: "Người có thể nhận",
      chose: "Trong đó chọn vị trí này",
    },
  },

  load: {
    question: "Ai đang có nhiều bài?",
    headline: ({ people: n, many }) =>
      `${n === 0 ? "Chưa có người nào" : people(n)} có từ ${songs(many)} trở lên`,
    text: ({ names, songs: n, shows, without, scope }) => {
      const most = () => {
        if (names.length === 1)
          return `${names[0]} có ${songs(n)}${shows > 1 ? `, trong ${count(shows, "chương trình")}` : ""}.`
        if (n === 1) return `Chưa ai có hơn ${songs(1)}.`
        return names.length === 2
          ? `${all(names)} cùng có ${songs(n)}.`
          : `${people(names.length)} cùng có ${songs(n)}, không ai nhiều hơn.`
      }
      return without === 0
        ? most()
        : `${most()} ${people(without)}${inYourShows(scope)} chưa có bài nào.`
    },
    nobody: ({ scope }) => `Chưa ai có bài trong ${upcoming(scope)}.`,
    rest: ({ people: n, least, most }) => {
      const amount = () => {
        if (least === most) return songs(most)
        return most - least === 1
          ? `${least} hoặc ${songs(most)}`
          : `từ ${least} đến ${songs(most)}`
      }
      return `${people(n)} khác có ${amount()}${n === 1 ? "" : " mỗi người"}. Dạng bảng có đủ mọi người.`
    },
    seeWithoutSong: "Xem ai chưa có bài",
    list: "Những người có nhiều bài nhất",
    inShows: (shows) => `Trong ${count(shows, "chương trình")}`,
    caption: "Số bài của từng người trong các chương trình sắp tới",
    head: { person: "Tên", songs: "Bài", shows: "Chương trình" },
  },

  time: {
    head: { weeks: "Tuần", months: "Tháng" },
    week: ({ first, last }) => span(first, last),
    running: {
      weeks: "Tuần này, tính đến hôm nay",
      months: "Tháng này, tính đến hôm nay",
    },
    now: "Nay",
    weekTick: ({ first, opens }) => (opens ? date(first) : String(first.day)),
    monthTick: ({ first }) => String(first.month),
    // The month stands in the tick already: "7/12".
    weekGroup: (_week) => "",
  },

  rehearsals: {
    question: "Mọi người có đến tập được không?",
    headline: ({ came, called }) =>
      came === 0
        ? "Không có người nào báo đến được"
        : say`Báo đến được ${of(came, called, "lần")}`,
    everybody: "Mọi người đều đến được",
    text: ({ rehearsals, period, scope, yes, late, no, silent }) => {
      const came = yes + late
      const ofThem = () => {
        if (late === 0) return ""
        if (came === 1) return "Lần đó là đến muộn."
        return late === came
          ? `Cả ${times(came)} đều là đến muộn.`
          : `Trong ${times(came)} đến được có ${times(late)} đến muộn.`
      }
      const others = [
        no > 0 && `${times(no)} không đến được`,
        silent > 0 && `${times(silent)} không trả lời`,
      ].filter((part) => part !== false)
      return [
        `${rehearsalsIn(period, scope, rehearsals)}.`,
        ofThem(),
        others.length > 0 && `${others.join(", ")}.`,
      ]
        .filter(Boolean)
        .join(" ")
    },
    note: "Ai tập 3 buổi thì được tính 3 lần. Người tập của mỗi buổi lấy theo phân công hiện tại.",
    none: ({ period, scope }) => `${rehearsalsIn(period, scope, 0)}.`,
    nobodyCalled: ({ rehearsals, period, scope }) =>
      `${rehearsalsIn(period, scope, rehearsals)} nhưng ${rehearsals === 1 ? "buổi đó không có" : "không buổi nào có"} người tập.`,
    nobodySaid: ({ rehearsals, period, scope }) =>
      `${rehearsalsIn(period, scope, rehearsals)} nhưng không ai trả lời. Khi mọi người trả lời ở Trang chủ, kết quả sẽ hiện ở đây.`,
    legend: {
      yes: "đến được",
      late: "đến muộn",
      no: "không đến được",
      // These rehearsals are over: nobody can answer any more.
      silent: "không trả lời",
    },
    caption: (period) =>
      `Câu trả lời về các buổi tập trong ${periodInside(period)}`,
    head: {
      yes: "Đến được",
      late: "Đến muộn",
      no: "Không đến được",
      silent: "Không trả lời",
      rehearsals: "Buổi tập",
    },
    together: ({ period, rehearsals }) =>
      `${periodOf(period)}, ${count(rehearsals, "buổi tập")}`,
    bar: ({ name, running, rehearsals, called }) => {
      if (rehearsals === 0)
        return `${name}, ${running ? "chưa có" : "không có"} buổi tập`
      return `${name}, ${count(rehearsals, "buổi tập")}${called === 0 ? ", không có người tập" : ""}`
    },
  },

  joined: {
    question: "Có thêm thành viên mới không?",
    headline: (joined) => count(joined, "thành viên mới"),
    text: ({ period, total }) =>
      `Tính trong ${periodInside(period)}. Câu lạc bộ hiện có ${members(total)}.`,
    note: "Không tính những người đã rời đi.",
    nobody: ({ period, total }) =>
      `${periodOf(period)} không có thành viên mới. Câu lạc bộ hiện có ${members(total)}.`,
    onlyYou: "Hiện câu lạc bộ chỉ có mình bạn.",
    caption: (period) => `Số thành viên mới trong ${periodInside(period)}`,
    head: { joined: "Thành viên mới", total: "Tổng số thành viên" },
    together: {
      weeks: "Số thành viên mới theo tuần",
      months: "Số thành viên mới theo tháng",
    },
    bar: ({ name, running, joined, total }) => {
      const nobody = running ? "chưa có" : "không có"
      return `${name}: ${joined === 0 ? `${nobody} thành viên mới` : `${count(joined, "thành viên mới")}`}, câu lạc bộ có ${people(total)}`
    },
  },

  ai: {
    question: "Câu lạc bộ dùng Lossify AI nhiều không?",
    headline: (messages) => count(messages, "tin nhắn"),
    text: ({ people: n, period }) =>
      n === 0
        ? `Tính trong ${periodInside(period)}.`
        : `${people(n)} đã hỏi trong ${periodInside(period)}.`,
    note: "Trang này chỉ có số liệu, không cho biết ai hỏi hay hỏi gì.",
    nobody: (period) => `${periodOf(period)} không ai dùng Lossify AI.`,
    allowance: ({ percent }) =>
      `Câu lạc bộ đã dùng ${percent}% hạn mức AI của máy chủ trong tháng này.`,
    allowanceUnderOne:
      "Câu lạc bộ đã dùng chưa đến 1% hạn mức AI của máy chủ trong tháng này.",
    allowanceGone:
      "Đã hết hạn mức AI của tháng này. Sang tháng sau dùng lại được.",
    caption: (period) =>
      `Số tin nhắn gửi Lossify AI trong ${periodInside(period)}`,
    head: { messages: "Tin nhắn" },
    together: {
      weeks: "Số tin nhắn theo tuần",
      months: "Số tin nhắn theo tháng",
    },
    bar: ({ name, running, messages }) => {
      const none = running ? "chưa có tin nhắn" : "không có tin nhắn"
      return `${name}: ${messages === 0 ? none : count(messages, "tin nhắn")}`
    },
  },
}
