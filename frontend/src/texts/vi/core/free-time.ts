import { say, unbroken } from "@/texts/say"
import type { CoreTexts } from "@/texts/en/core"
import type { Day } from "@/texts/day"
import type { HelpedDays, TimesOfDay } from "@/texts/en/core/free-time"
import {
  all,
  atStart,
  count,
  date,
  day,
  dayShort,
  first,
  of,
  span,
  spokenOf,
  weekdayShort,
} from "@/texts/vi/words"

/** " của An". null: the reader's own, which needs no word. */
const whose = (name: string | null) => (name === null ? "" : ` của ${name}`)
const forWhom = (name: string | null) => (name === null ? "" : ` cho ${name}`)
const spokenTime = ({ from, to }: { from: string; to: string }) =>
  `từ ${from} đến ${to}`
const PARTS = {
  all: "Cả ngày",
  morning: "Sáng",
  noon: "Trưa",
  afternoon: "Chiều",
  evening: "Tối",
}
type Part = keyof typeof PARTS
const inside = (part: Part) => PARTS[part].toLowerCase()
/** "tuần trước", seen from week `n`. `before`: any other week, by its dates. */
const weekBefore = (n: number, before: { first: Day; last: Day } | null) =>
  before ? weekOf(before) : n === 0 ? "tuần trước" : "tuần này"
/** "tuần 4–10/1" */
const weekOf = ({ first, last }: { first: Day; last: Day }) =>
  unbroken(`tuần ${span(first, last)}`)
/** "tuần sau", "tuần 4–10/1" */
const weekFromNow = (n: number, week: { first: Day; last: Day }) =>
  ["tuần này", "tuần sau"][n] ?? weekOf(week)

/** "tối T4 23/12", "sáng và chiều T7 26/12". Hours stand behind their day, as everywhere: "T6 25/12, 19:00–21:00" */
const onDay = (name: string, times: TimesOfDay["times"]) => {
  const said = times.map((time) =>
    unbroken(typeof time === "string" ? inside(time) : time.time)
  )
  // No line ends between a day and what is said next to it.
  return times.some((time) => typeof time !== "string")
    ? `${name},\u00a0${all(said)}`
    : `${all(said)}\u00a0${name}`
}
/** Not commas between the days: the hours of one would read as those of the next. */
const onDays = ({ weeks, days }: HelpedDays) =>
  `${weeks ? ` trong ${count(weeks.count, "tuần")} từ ${date(weeks.from)}` : ""}: ${days
    .map(({ day: d, times }) =>
      onDay(weeks ? weekdayShort(d) : dayShort(d), times)
    )
    .join("; ")}`

/** In front of “giờ rảnh”. */
const changed = (changes: number) =>
  changes > 1 ? `${count(changes, "thay đổi")} về ` : ""

export const freeTime: CoreTexts["freeTime"] = {
  what: "giờ rảnh",
  how: ({ isTouch }) =>
    `Chọn ô giờ rảnh, hoặc kéo ${isTouch ? "ngang để chọn nhiều ngày" : "để chọn nhiều ô"}. Bấm vào giờ bên trái để chọn nửa tiếng.`,
  howByKeyboard:
    "Phím mũi tên để di chuyển, Page Up và Page Down để sang buổi khác, phím cách để chọn, giữ Shift cùng phím mũi tên để chọn nhiều ô. Phím Home để tới giờ ở đầu hàng, rồi phím cách để mở từng nửa tiếng.",
  zone: ({ zone, offset }) =>
    zone
      ? `Giờ ở đây tính theo múi giờ ${zone} (${offset}).`
      : `Giờ ở đây tính theo giờ Việt Nam (${offset}).`,
  saved: "Đã lưu",
  notSaved: ({ name, changes = 1 }) =>
    `Chưa lưu được ${changed(changes)}giờ rảnh${whose(name)}.`,
  offline: ({ name, changes = 1 }) =>
    `Không có mạng nên chưa lưu được ${changed(changes)}giờ rảnh${whose(name)}.`,

  which: "Tuần nào?",
  week: (n) => ["Tuần này", "Tuần sau"][n] ?? `${count(n, "tuần")} nữa`,
  filledIn: "đã điền",
  weekdayEvenings: "Chọn tối T2–T6",
  sameAs: ({ n, before }) => `Giống ${weekBefore(n, before)}`,
  copyTo: ({ weeks }) =>
    `Chép sang ${weeks === 1 ? "tuần" : count(weeks, "tuần")} còn trống`,
  goOn: (n) => (n === 0 ? "Điền tuần sau" : "Điền tuần tiếp theo"),

  done: {
    days: ({ days, name }) =>
      days.length === 1
        ? `Đã đổi giờ rảnh ${dayShort(days[0])}${whose(name)}`
        : name === null
          ? `Đã đổi giờ rảnh của ${count(days.length, "ngày")}`
          : `Đã đổi giờ rảnh ${count(days.length, "ngày")} của ${name}`,
    marked: ({ day: d, part, name }) =>
      `Đã chọn ${inside(part)} ${dayShort(d)}${forWhom(name)}`,
    cleared: ({ day: d, part, name }) =>
      `Đã bỏ ${inside(part)} ${dayShort(d)}${whose(name)}`,
    weekdayEvenings: ({ name }) =>
      `Đã chọn ${unbroken("tối T2–T6")}${forWhom(name)}`,
    sameAs: ({ n, before, name }) =>
      `Đã thêm giờ rảnh giống ${weekBefore(n, before)}${forWhom(name)}`,
    copied: ({ weeks, name }) =>
      `Đã điền ${all(weeks.map(weekOf))}${forWhom(name)}`,
    week: ({ n, week, name }) =>
      `Đã bỏ giờ rảnh ${weekFromNow(n, week)}${whose(name)}`,
    saved: ({ days, name }) =>
      `Đã lưu giờ rảnh ${all(days.map(weekdayShort))}${forWhom(name)}`,
  },

  parts: PARTS,
  hour: "Giờ",
  columnDay: ({ day: d, isToday }) => (isToday ? "Nay" : weekdayShort(d)),
  over: "Đã qua",
  overFree: "Đã qua, lúc đó rảnh",
  spoken: {
    day: ({ day: d, isToday }) =>
      `${isToday ? `Hôm nay ${date(d)}` : day(d)}, điền giờ lẻ`,
    cell: ({ day: d, part, from, to }) => {
      if (part === "all") return `${day(d)}, ${inside(part)}`
      // In a sentence. In front of a row "Sáng" is enough.
      const name = part ? `buổi ${inside(part)}, ` : ""
      return `${day(d)}, ${name}${spokenTime({ from, to })}`
    },
    halves: (hour) => `${hour}, từng nửa tiếng`,
    some: (times) => `rảnh ${all(times.map(spokenTime))}, sửa giờ`,
    someHalves: (times) =>
      `rảnh ${all(times.map(spokenTime))}, mở từng nửa tiếng`,
    now: ({ day: d, times }) =>
      times.length > 0
        ? `${day(d)}: rảnh ${all(times.map(spokenTime))}.`
        : `${day(d)}: không có giờ rảnh.`,
  },

  dialog: {
    question: "Rảnh từ mấy giờ đến mấy giờ?",
    none: "Không rảnh ngày này.",
    time: (n) => `Khoảng giờ rảnh ${n}`,
    from: "Từ",
    to: "Đến",
    remove: (time) => `Bỏ khoảng ${spokenTime(time)}`,
    add: ({ isFirst }) => (isFirst ? "Thêm giờ rảnh" : "Thêm khoảng giờ khác"),
    save: "Lưu giờ rảnh",
    saveNone: "Lưu",
    also: "Cũng rảnh giờ này vào",
    over: "Giờ này đã qua",
  },

  fill: {
    question: ({ name }) => `${name} rảnh lúc nào?`,
    howTo: ({ name, isInvited }) =>
      `Chọn đến đâu lưu đến đó. ${isInvited ? `Khi tham gia, ${name} sẽ` : name} thấy bạn điền giúp và sửa lại được.`,
    start: "Điền giúp",
    full: "Điền giúp giờ rảnh",
    change: "Sửa giúp giờ rảnh",
    nobodyYet: "Chưa điền giờ rảnh",
    byThem: ({ name }) => `${name} tự điền`,
    notThatWeek: ({ name, n, week }) =>
      `${name} chưa điền ${weekFromNow(n, week)}`,
    byOther: ({ by, changed }) =>
      `${atStart(first(by, 3))} ${changed ? "sửa giúp" : "điền giúp"}`,
    putBack: "Trả lại như cũ",
    putBackDone: ({ name }) => `Đã trả lại giờ rảnh${whose(name)} như cũ`,
    step: ({ n, of: all }) => say`Người ${of(n, all)}`,
    stepSpoken: ({ n, of: all }) =>
      `Người ${spokenOf(n, all)}, chọn người khác`,
    done: ({ name }) => `${name}, đã điền`,
    next: "Người tiếp theo",
  },

  helped: {
    note: ({ by, changed }) =>
      `${atStart(first(by, 3))} ${changed ? "sửa giúp" : "điền giúp"} bạn giờ rảnh.`,
    added: (days) => `Thêm${onDays(days)}`,
    removed: (days) => `Bỏ${onDays(days)}`,
    right: "Đúng rồi",
    changed: "Đã lưu thay đổi của bạn.",
    review: "Xem lại",
  },
}
