import type { Day } from "@/texts/day"
import type { ShowTexts } from "@/texts/en/show"
import { say, unbroken } from "@/texts/say"
import {
  all,
  count,
  countdownInside,
  day,
  dayInside,
  first,
  minutes,
  of,
  span,
} from "@/texts/vi/words"

const NAMED = 3

const ofWeek = ({
  n,
  first: monday,
  last,
}: {
  n: number
  first: Day
  last: Day
}) => ["tuần này", "tuần sau"][n] ?? `tuần ${span(monday, last)}`

const called = (people: number) =>
  people === 0 ? "Chưa có người tập" : `${count(people, "người")} tập`

export const planner: ShowTexts["planner"] = {
  what: "trang xếp lịch tập",
  backToRehearsals: "Về Lịch tập",
  adminsOnly: "Chỉ người phụ trách xếp được lịch tập",
  adminsOnlyWhy: "Bạn xem lịch và trả lời ở mục Lịch tập.",
  showOver: "Chương trình này đã diễn",
  showOverWhy: ({ show, day, mayMove }) =>
    `${show} đã diễn hôm ${dayInside(day)}/${day.year}. ${mayMove ? "Nếu chương trình dời sang ngày khác, đổi ngày diễn rồi xếp lịch tập." : "Nếu chương trình dời sang ngày khác, nhờ quản trị viên câu lạc bộ đổi ngày diễn."}`,
  changeDate: "Đổi ngày diễn",
  gone: "Không mở được buổi tập này",
  goneWhy: "Buổi tập có thể đã bị hủy.",

  forShow: ({ show, days }) => `${show}, ${countdownInside(days)} diễn`,
  forShowOver: ({ show }) => `${show}, đã diễn`,

  save: "Lưu thay đổi",
  book: "Xếp lịch tập",
  discard: "Bỏ thay đổi",
  removeThis: {
    cancel: "Hủy buổi tập này",
    delete: "Xóa buổi tập này",
  },
  alreadyBooked: "Buổi tập này đã có trong lịch",
  notSaved: "Chưa lưu được buổi tập.",
  draftKept: "Những gì bạn nhập lần trước vẫn còn ở đây",
  startOver: "Nhập lại từ đầu",

  saved: {
    planned: "Đã xếp lịch tập",
    newTime: "Đã dời buổi tập",
    newPlace: "Đã đổi địa điểm",
    changed: "Đã lưu thay đổi",
    text: "Lịch đã có trong Lossify. Nhắn vào nhóm chat để ai cũng biết.",
    another: "Xếp buổi khác",
  },

  songs: {
    question: "Bài nào?",
    who: "Buổi này tập gì?",
    pick: "Chọn bài",
    everyone: "Cả chương trình",
    everyoneText: (people) => {
      if (people === 0) return "Chương trình này chưa có thành viên."
      return people === 1
        ? "Chương trình này mới có 1 thành viên. Người đó tập cả buổi."
        : `Cả ${count(people, "người")} trong chương trình tập từ đầu đến cuối buổi.`
    },
    noLineup: ({ lineup }) =>
      say`Chưa có setlist. ${lineup("Thêm bài vào setlist")} trước, hoặc chọn “Cả chương trình”.`,
    fromLineup: "Các bài trong setlist",
    nobodyOnIt: "Chưa có người",
    bookedIn: (rehearsals) =>
      rehearsals === 0
        ? "Chưa có trong buổi tập nào"
        : `Có trong ${count(rehearsals, "buổi tập")}`,
    choosing: ({ isOnly }) =>
      isOnly ? "Đang chọn giờ tập" : "đang chọn giờ một buổi nữa",
    bookedInOther: (rehearsals) =>
      rehearsals === 0
        ? "Chưa có trong buổi tập nào khác"
        : `Có trong ${count(rehearsals, "buổi tập")} khác`,
    leftLineup: (songs) =>
      `${count(songs, "bài")} đã ra khỏi setlist. Khi lưu, ${songs === 1 ? "bài này" : "các bài này"} cũng bị bỏ khỏi buổi tập.`,
  },

  order: {
    title: "Thứ tự bài",
    why: "Thứ tự này quyết định ai phải đến trước, ai được về sớm.",
    lessWaiting: "Giảm thời gian chờ",
    shortened: ({ minutes: n }) =>
      n === 0
        ? "Đã đổi thứ tự. Mọi người bớt phải chờ một chút."
        : `Đã đổi thứ tự. Mọi người bớt chờ tổng cộng ${minutes(n)}.`,
    alreadyBest: "Thứ tự này đã ít phải chờ nhất rồi.",
    instructions:
      "Nhấn phím cách để nhấc bài lên, phím mũi tên để di chuyển, phím cách lần nữa để đặt xuống, phím Esc để hủy.",
    pickedUp: ({ song, place, all }) =>
      `Đã nhấc ${song}, bài thứ ${place} trong ${count(all, "bài")}.`,
    over: ({ song, place, all }) =>
      `${song} sẽ là bài thứ ${place} trong ${count(all, "bài")}.`,
    moved: ({ song, place, all }) =>
      `${song} giờ là bài thứ ${place} trong ${count(all, "bài")}.`,
    stays: ({ song, place, all }) =>
      `${song} vẫn là bài thứ ${place} trong ${count(all, "bài")}.`,
    drag: ({ song }) => `Di chuyển ${song}`,
    moveUp: ({ song }) => `Chuyển ${song} lên`,
    moveDown: ({ song }) => `Chuyển ${song} xuống`,
  },

  when: {
    question: "Khi nào?",
    howLong: "Tập bao lâu?",
    betterTime: "Tìm giờ hợp hơn",
    date: "Ngày",
    start: "Bắt đầu",
    end: "Kết thúc",
    askedAgain: (people) =>
      `${count(people, "người")} đã trả lời. Đổi giờ hoặc địa điểm thì ${people === 1 ? "người đó" : "họ"} phải trả lời lại.`,
  },

  times: {
    find: "Tìm giờ",
    best: "Gợi ý",
    everyHour: "Từng giờ",
    bestOf: (untilShow) =>
      `Nhiều người rảnh nhất ${untilShow ? "từ nay đến ngày diễn" : "trong 14 ngày tới"}`,
    songsFirst: "Chọn bài trước để xem giờ nào nhiều người rảnh.",
    notLoaded: "Chưa tải được giờ rảnh. Bạn vẫn tự chọn giờ được.",
    nobodyMarked: (untilShow) =>
      `Chưa ai điền giờ rảnh ${untilShow ? "từ nay đến ngày diễn" : "cho 2 tuần tới"}. Nhắc mọi người điền, hoặc tự chọn giờ.`,
    none: (untilShow) =>
      `${untilShow ? "Từ nay đến ngày diễn" : "2 tuần tới"} không ai rảnh trọn buổi. Thử rút ngắn buổi tập hoặc tự chọn giờ.`,
    someUnknown: ({ unknown, called: all }) =>
      say`${of(unknown, all, "người")} tập buổi này chưa điền giờ rảnh, nên chưa biết ${unknown === 1 ? "người đó" : "họ"} có đến được không.`,
    // Without the total: "8/12 người" next to "25/12" would look like another day.
    free: ({ free }) => `${count(free, "người")} rảnh`,
    more: (times) => `Xem thêm ${count(times, "khung giờ")}`,
    everyone: "Mọi người đều rảnh.",
    otherTimes: ({ names }) => `${first(names, NAMED)} rảnh giờ khác.`,
    notThatWeek: ({ names }) =>
      `${first(names, NAMED)} chưa điền giờ rảnh tuần đó.`,
    elsewhere: ({ names }) => `${first(names, NAMED)} có buổi tập khác.`,
    anyTime: ({ from, to }) => `Giờ nào từ ${from} đến ${to} cũng được.`,
    sameFree: ({ people, from, to }) =>
      `Từ ${from} đến ${to} đều có ${count(people, "người")} rảnh.`,
  },

  hours: {
    missing: (people) => `${people} chưa điền`,
    chosenWeek: "có giờ đang chọn",
    best: "Nhiều người rảnh nhất",
    none: "Không ai rảnh trọn buổi. Thử rút ngắn buổi tập hoặc tự chọn giờ.",
    how: "Số trong ô là số người rảnh trọn khoảng giờ đó. Bấm vào giờ bên trái để xem từng nửa tiếng.",
    howByKeyboard:
      "Phím mũi tên để di chuyển, Page Up và Page Down để sang buổi khác trong ngày, phím cách để chọn giờ bắt đầu. Phím Home để tới giờ ở đầu hàng, rồi phím cách để mở từng nửa tiếng.",
    planned: "Đã có buổi tập",
    cell: ({ day: d, from, to, free, isPlanned }) =>
      `${day(d)}, từ ${from} đến ${to}, ${count(free, "người")} rảnh${isPlanned ? ", đã có buổi tập" : ""}`,
    over: "đã qua",
    afterShow: "sau buổi diễn",
    // Without the total: "9/14 người" next to "4–10/1" would look like another date.
    someUnknown: ({ unknown, week }) =>
      `${count(unknown, "người")} chưa điền giờ rảnh ${ofWeek(week)}.`,
    nobody: ({ week }) =>
      `Chưa ai điền giờ rảnh ${ofWeek(week)}. Nhắc mọi người điền, hoặc tự chọn giờ.`,
  },

  where: {
    question: "Ở đâu?",
    place: "Địa điểm",
    recent: "Địa điểm dùng gần đây",
    note: "Ghi chú (nếu cần)",
    noteExample: "Chạy cả chương trình, nhớ mang dây jack",
  },

  who: {
    title: "Ai đến được",
    people: "Người tập",
    noTime: "Chưa chọn giờ",
    called,
    calledFor: ({ people, minutes: n, aside }) =>
      people === 0
        ? called(0)
        : say`${called(people)}${aside(` ${minutes(n)}`)}`,
    free: (people) =>
      people === 0 ? "Không ai rảnh" : `${count(people, "người")} rảnh`,
    cannot: (people) => `${people} bận`,
    otherTimes: (people) => `${people} rảnh giờ khác`,
    unsure: (people) => `${people} chưa rõ`,
    seeWhoComes: "Xem ai đến được",
    seeWho: "Xem người tập",
    pickSongs: "Chọn bài để xem ai tập buổi này.",
    groups: {
      cannot: "Bận",
      "other-times": "Rảnh giờ khác",
      unsure: "Chưa rõ",
      can: "Rảnh",
    },
    said: {
      yes: "Đã báo đến được",
      late: "Đã báo đến muộn",
      no: "Đã báo không đến được",
    },
    elsewhere: ({ show, time }) => `Có buổi tập ${show ?? "khác"}, ${time}`,
    freeForSongs: "Chỉ rảnh đúng lúc tập bài của mình",
    freeFrom: ({ time }) => `Rảnh từ ${time}`,
    freeUntil: ({ time }) => `Rảnh đến ${time}`,
    freeThatDay: ({ times }) => `Hôm đó rảnh ${all(times.map(unbroken))}`,
    notThatDay: "Không điền giờ nào ngày này",
    wholeTime: "Cả buổi",
    someone: "Thành viên cũ",
  },
}
