import type { ShowTexts } from "@/texts/en/show"
import type { Choice } from "@/texts/en/show/rehearsals"
import { say } from "@/texts/say"
import {
  all,
  count,
  countdownInside,
  day,
  dayInside,
  first,
} from "@/texts/vi/words"

const NAMED = 4

const CHOICES: Record<Choice, string> = {
  songs: "các bài cần tập",
  date: "ngày",
  time: "giờ",
  place: "địa điểm",
  note: "ghi chú",
}

export const rehearsals: ShowTexts["rehearsals"] = {
  what: "lịch tập",
  empty: {
    title: "Chưa có buổi tập nào",
    plan: "Chọn bài, Lossify tìm giờ nhiều người rảnh nhất.",
    wait: "Khi người phụ trách xếp lịch tập, giờ và địa điểm sẽ hiện ở đây.",
    titleOver: "Không có buổi tập nào",
    over: "Chương trình này đã diễn xong.",
  },
  toGo: (rehearsals) =>
    rehearsals === 0
      ? "Sắp tới chưa có buổi tập nào"
      : `Còn ${count(rehearsals, "buổi tập")}`,
  filter: "Lọc buổi tập",
  mine: "Của bạn",
  all: "Tất cả",
  seeFreeTime: "Xem giờ rảnh",
  others: (rehearsals) => `${count(rehearsals, "buổi tập")} tiếp theo`,
  past: (rehearsals) => `Buổi tập đã qua (${rehearsals})`,

  calendar: {
    label: "Lịch",
    byDate: "Buổi tập theo ngày",
    booked: ({ day: d, rehearsals }) =>
      `${day(d)}, ${count(rehearsals, "buổi tập")}`,
    showOn: (d) => `${day(d)}, ngày diễn`,
    withYou: "Buổi bạn tập",
    withoutYou: "Buổi bạn không tập",
    any: "Buổi tập",
    showDay: (d) => `Ngày diễn: ${dayInside(d)}`,
  },

  next: (days) => `Buổi tập tới, ${countdownInside(days)}`,
  neededAround: ({ time }) => `Bạn tập khoảng ${time}`,
  neededAll: "Bạn tập cả buổi",
  notNeeded: "Buổi này không có bài của bạn",
  ownNote: {
    said: ({ note }) => `Ghi chú của bạn: “${note}”`,
    delete: "Xóa ghi chú",
    deleted: "Đã xóa ghi chú của bạn",
    failed: "Chưa xóa được ghi chú.",
  },
  wholeCast: "Tập cả chương trình",
  songs: "Thứ tự bài",

  now: {
    where: ({ time, place, wholeCast }) =>
      `${time}, ${place}${wholeCast ? ", tập cả chương trình" : ""}`,
    whoComes: "Ai đến được?",
    allSongs: "Xem tất cả bài thiếu người",
    fewerSongs: "Thu gọn",
    earlier: (songs) => `${count(songs, "bài")} trước đó`,
    song: ({ from, to, plan }) =>
      say`Bây giờ${plan(`, dự kiến ${from}–${to}`)}`,
    planned: ({ time, spoken }) => say`${spoken("Dự kiến ")}${time}`,
    needsSomeone: "chưa có người",
    said: {
      yes: ({ name }) => name,
      late: ({ name, mark, note }) =>
        say`${name} ${mark(note ? `đến muộn (${note})` : "đến muộn")}`,
      no: ({ name, mark }) => say`${name} ${mark("không đến được")}`,
      none: ({ name, mark }) => say`${name} ${mark("chưa trả lời")}`,
    },
  },

  answers: {
    writeDown: "ghi câu trả lời",
    openPerson: ({ name }) => `Xem thêm về ${name}`,
    when: "Mấy giờ đến?",
    whenFor: ({ name }) => `Mấy giờ ${name} đến?`,
    noTime: "Chưa rõ giờ",
    wrote: {
      yes: ({ name }) => `${name}: đến được`,
      late: ({ name, time }) => `${name}: đến muộn${time && `, lúc ${time}`}`,
      no: ({ name }) => `${name}: không đến được`,
    },
    notSaved: ({ name }) => `Chưa lưu được câu trả lời của ${name}.`,
    changedSince:
      "Không hoàn tác được vì câu trả lời hoặc buổi tập đã thay đổi.",
    notUndone: "Chưa hoàn tác được.",
  },

  edit: "Sửa buổi tập",
  editOn: (d) => `Sửa buổi tập ${dayInside(d)}`,
  moreOn: (d) => `Thao tác khác cho buổi tập ${dayInside(d)}`,
  removal: {
    cancel: {
      action: "Hủy buổi tập",
      done: (d) => `Đã hủy buổi tập ${dayInside(d)}`,
      failed: "Chưa hủy được buổi tập.",
    },
    delete: {
      action: "Xóa buổi tập",
      done: (d) => `Đã xóa buổi tập ${dayInside(d)}`,
      failed: "Chưa xóa được buổi tập.",
    },
  },
  cancelQuestion: (d) => `Hủy buổi tập ${dayInside(d)}?`,
  cancelText: ({ people, share }) =>
    `Buổi này có ${count(people, "người")} tập. Lossify không tự báo cho ${people === 1 ? "người đó" : "họ"}. Hủy xong, bạn có thể ${share ? "chia sẻ" : "sao chép"} tin báo hủy để gửi vào nhóm chat.`,

  warnings: {
    doubleBooked: ({ names, show }) =>
      `${first(names, NAMED)} có buổi tập ${show ?? "khác"} cùng giờ.`,
    placeTaken: "Địa điểm này đã có buổi tập khác cùng giờ.",
    notFree: ({ names }) =>
      `${first(names, NAMED)} chưa báo rảnh trọn buổi này.`,
    past: "Giờ này đã qua.",
    afterShow: "Lúc đó chương trình đã diễn xong.",
    noSongs: "Buổi tập này không còn bài nào.",
    without: ({ names, parts, song }) =>
      `Vắng ${all(names)} thì “${song}” thiếu ${all(parts)}.`,
    withoutMore: (songs) => `${count(songs, "bài")} khác cũng thiếu người.`,
  },

  changed: (what) => all(what.map((choice) => CHOICES[choice])),
}
