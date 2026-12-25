import type { ShowTexts } from "@/texts/en/show"
import { say } from "@/texts/say"
import {
  all,
  atStart,
  count,
  dayInside,
  dayShort,
  either,
  first,
  spokenOf,
  weekdayInside,
} from "@/texts/vi/words"

const persons = (n: number) => count(n, "người")
/** "An", "3 người" */
const nameOrNumber = (names: string[]) =>
  names.length === 1 ? names[0] : persons(names.length)
const NAMES = 3
const NAMED_PARTS = 4

const isOpen = {
  answer: "chưa trả lời",
  songs: "chưa có bài nào",
  free: "chưa điền giờ rảnh",
  parts: "chưa chọn giọng hát, nhạc cụ",
}

export const people: ShowTexts["people"] = {
  what: "danh sách thành viên",
  hint: ({ ask }) =>
    ask
      ? `Chọn tên để xem bài của từng người. Muốn đổi phân công hay lịch tập thì hỏi ${either(ask) || "quản trị viên câu lạc bộ"}.`
      : "Chọn tên để xem bài của từng người.",
  emptyWhy: "Người phụ trách sẽ thêm mọi người vào đây.",
  emptyHowTo: "Thêm người hát và người chơi nhạc, rồi phân công từng bài.",
  noMatch: ({ text, only }) =>
    only
      ? `Không tìm thấy “${text}” trong số người ${isOpen[only]}.`
      : `Không tìm thấy “${text}” trong chương trình này.`,
  shown: ({ shown, people }) => spokenOf(shown, people, "người"),
  copyNames: "Sao chép tên",

  search: {
    label: "Tìm người theo tên, giọng hát hoặc nhạc cụ",
    placeholder: "Tên hoặc nhạc cụ",
    byName: "Theo tên",
    bySongs: "Nhiều bài nhất",
    order: ({ chosen }) => `${chosen}, thứ tự sắp xếp`,
    canPlay: "Có thể nhận",
  },

  chips: {
    label: "Lọc thành viên",
    answer: "Chưa trả lời",
    answerFor: ({ day, isNear }) =>
      `Chưa trả lời buổi ${isNear ? weekdayInside(day.weekday) : dayShort(day)}`,
    answerForSpoken: ({ day }) => `Chưa trả lời buổi ${dayInside(day)}`,
    songs: "Chưa có bài",
    free: "Chưa điền giờ rảnh",
    parts: "Chưa chọn giọng hát, nhạc cụ",
  },
  open: {
    answer: (n) => `${persons(n)} chưa trả lời`,
    songs: (n) => `${persons(n)} chưa có bài nào`,
    free: (n) => `${persons(n)} chưa điền giờ rảnh`,
    parts: (n) => `${persons(n)} chưa chọn giọng hát, nhạc cụ`,
  },
  done: {
    answer: "Mọi người đều đã trả lời.",
    songs: "Ai cũng đã có bài.",
    free: "Đã có giờ rảnh của mọi người.",
    parts: "Mọi người đều đã chọn giọng hát, nhạc cụ.",
  },

  row: {
    you: "(bạn)",
    admin: "Người phụ trách",
    noParts: "Chưa chọn giọng hát, nhạc cụ",
    songs: ({ songs, isOver }) => {
      if (songs > 0) return count(songs, "bài")
      return isOver ? "Không có bài" : "Chưa có bài"
    },
  },
  summary: ({ isMe, songs, unanswered, cannot, coming, freeDays }) => {
    const rehearsals = (n: number) => count(n, "buổi tập")
    const has =
      songs === 0 ? "chưa có bài nào" : `có ${count(songs ?? 0, "bài")}`
    return [
      songs !== null && `${isMe ? `Bạn ${has}` : atStart(has)}.`,
      unanswered > 0 && `Chưa trả lời ${rehearsals(unanswered)}.`,
      cannot > 0 && `Không đến được ${rehearsals(cannot)}.`,
      // Then it is every one of them.
      coming === 1 && "Đến được buổi tập sắp tới.",
      coming > 1 && `Đến được cả ${rehearsals(coming)}.`,
      freeDays === 0 && "Chưa điền giờ rảnh cho 2 tuần tới.",
      freeDays !== null &&
        freeDays > 0 &&
        (freeDays < 14
          ? `Rảnh ${count(freeDays, "ngày")} trong 2 tuần tới.`
          : "Rảnh cả 2 tuần tới."),
    ]
      .filter(Boolean)
      .join(" ")
  },
  past: ({ isMe, songs }) => {
    const had =
      songs === 0 ? "không có bài nào" : `đã diễn ${count(songs, "bài")}`
    return `${isMe ? `Bạn ${had}` : atStart(had)}.`
  },

  songs: {
    title: "Bài hát",
    what: "bài hát",
    ideas: "Bài đề xuất",
    noneYet: "Chưa có bài nào.",
    noneYetForMe: "Bạn chưa có bài nào.",
    none: "Không có bài nào",
    needPeople: (songs) => `${count(songs, "bài")} chưa đủ người`,
    change: ({ song }) => `Đổi người nhận bài ${song}`,
  },
  tellThem: "Nhắn người được chọn",

  rehearsals: {
    what: "lịch tập",
    none: "Chưa có buổi tập nào.",
    noAnswer: "Chưa trả lời",
  },
  freeTime: {
    what: "giờ rảnh",
    none: "Chưa điền cho 2 tuần tới.",
    more: (days) => `và ${count(days, "ngày")} khác`,
    times: (times) =>
      all(
        times.map((time) => {
          if (time === "all-day") return "cả ngày"
          return time.to ? `${time.from}–${time.to}` : `từ ${time.from}`
        })
      ),
  },

  parts: {
    can: (parts) => `Có thể nhận ${parts.join(", ")}`,
    chosenBy: ({ by }) => `${atStart(by)} chọn giúp`,
    choseThese: ({ name }) => `${name} tự chọn`,
    choose: "Chọn giọng hát, nhạc cụ",
    change: "Sửa giọng hát, nhạc cụ",
    changeMine: "Sửa giọng hát, nhạc cụ",
    question: ({ name }) => `${name} hát hoặc chơi nhạc cụ gì?`,
    howTo: ({ name }) =>
      `Chọn đến đâu lưu đến đó. ${name} thấy bạn chọn giúp và sửa lại được.`,
    label: ({ name }) => `Giọng hát, nhạc cụ của ${name}`,
    failed: ({ name }) => `Chưa lưu được giọng hát, nhạc cụ của ${name}.`,
    justChosen: ({ name, parts }) =>
      `${name} vừa tự chọn: ${parts.join(", ")}.`,
    justCorrected: ({ by, parts }) =>
      `${atStart(by)} vừa sửa giúp: ${parts.join(", ")}.`,
  },

  role: {
    give: "Chọn làm người phụ trách",
    take: "Gỡ quyền phụ trách",
    given: ({ name }) => `Đã chọn ${name} làm người phụ trách`,
    taken: ({ name }) => `Đã gỡ quyền phụ trách của ${name}`,
    failed: ({ name }) => `Chưa lưu được quyền của ${name}.`,
    question: ({ name }) => `Gỡ quyền phụ trách của ${name}?`,
    questionWhy:
      "Chương trình này sẽ không còn người phụ trách. Quản trị viên câu lạc bộ vẫn sửa được.",
    keep: "Giữ nguyên",
  },

  add: {
    howTo: ({ show }) => `Chọn người tham gia ${show}.`,
    search: "Tìm theo tên hoặc nhạc cụ",
    picked: (n) => (n === 0 ? "Chưa chọn ai" : `Đã chọn ${persons(n)}`),
    pickAll: (n) => `Chọn cả ${persons(n)}`,
    unpickAll: "Bỏ chọn những người này",
    pickedLabel: "Đã chọn",
    unpick: ({ name }) => `Bỏ chọn ${name}`,
    more: (n) => `và ${persons(n)} khác`,
    fewer: "Thu gọn",
    submit: (n) => `Thêm ${persons(n)}`,

    what: "danh sách thành viên câu lạc bộ",
    groups: {
      removed: "Vừa đưa ra khỏi chương trình",
      joinedToday: "Tham gia hôm nay",
      canPlay: (parts) => `Có thể nhận vị trí đang thiếu: ${parts.join(", ")}`,
      others: "Những người khác",
      club: "Trong câu lạc bộ",
    },
    invited: "Đã mời",
    returns: ({ songs, takenOver }) => {
      if (songs === 0) return "Trở lại như trước"
      return `Nhận lại ${count(songs, "bài")}${takenOver ? ", người nhận thay vẫn giữ bài" : ""}`
    },
    everyoneIsIn: "Cả câu lạc bộ đã ở trong chương trình này",
    nobodyPlays: (parts) =>
      `Không còn ai trong câu lạc bộ có thể nhận ${either(parts)}.`,
    alreadyIn: (names) => `${first(names, NAMES)} đã ở trong chương trình này.`,

    sameAs: "Chọn mọi người trong",
    samePicked: (n) => `đã chọn ${n}`,
    sameAllIn: ({ show }) =>
      `Mọi người trong ${show} đều đã ở trong chương trình này.`,
    sameFailed: ({ show }) => `Chưa tải được danh sách thành viên của ${show}.`,

    done: ({ names, show }) => `Đã thêm ${nameOrNumber(names)} vào ${show}`,
    sayHello: "Lossify không tự báo cho ai, nên bạn cần nhắn tin.",
    withoutSongs: (names) =>
      `Đã thêm lại ${first(names, NAMES)}, nhưng chưa có bài`,
    withoutSongsWhy: "Đã quá lâu, không khôi phục được bài cũ.",
    stillIn: ({ names, show }) => `${nameOrNumber(names)} vẫn ở trong ${show}`,
    stillInWhy: (people) =>
      `${people === 1 ? "Người này" : "Họ"} đã có bài, đã trả lời về buổi tập hoặc đồ cần mang, hoặc đã thêm ảnh hậu trường.`,
    undoFailed: ({ names, show }) =>
      `Chưa hoàn tác được. ${nameOrNumber(names)} vẫn ở trong ${show}.`,
  },

  newcomer: {
    title: "Chưa thấy người cần thêm?",
    unknown: ({ name }) => `Câu lạc bộ chưa có ai tên “${name}”.`,
    howTo: ({ hasLink, ask }) => {
      const link = "Người mới vào câu lạc bộ bằng link mời."
      if (hasLink)
        return ask.length > 0 ? `${link} Nhờ ${either(ask)} gửi link.` : link
      return ask.length > 0
        ? `${link} Hiện chưa có link nào dùng được, nhờ ${either(ask)} tạo link.`
        : `${link} Hiện chưa có link nào dùng được.`
    },
    turnOn: "Tạo link mời",
    email: "Email của người mới",
    invited: ({ email }) => `Đã mời ${email}`,
    invitedWhy:
      "Lossify không gửi email. Nhắn người đó đăng nhập bằng đúng email này rồi chọn “Tham gia”.",
    alreadyInvited:
      "Email này đã được mời. Tìm trong mục “Đã mời, chưa tham gia”.",
    alreadyInClub: "Email này đã có trong câu lạc bộ. Tìm theo tên.",
    failed: "Chưa thêm được. Thử lại.",
  },

  remove: {
    action: "Đưa ra khỏi chương trình",
    pending: "Đang lưu…",
    keep: "Giữ nguyên",
    question: ({ name, show }) => `Đưa ${name} ra khỏi ${show}?`,
    questionWhy:
      "Bạn hoàn tác được. Nếu thêm lại trong 15 phút, bài và câu trả lời vẫn như cũ.",
    leavesEmpty: "Cần người thay",
    staysFilled: "Vẫn còn người",
    place: ({ part, song, quiet }) => say`${part} ${quiet("bài")} ${song}`,
    placeWhy: ({ staying, isIdea }) => {
      if (staying.length === 0) return "Bài đề xuất"
      const names = first(staying, NAMES)
      return isIdea ? `Bài đề xuất, vẫn còn ${names}` : `Vẫn còn ${names}`
    },
    rehearsals: ({ name, rehearsals }) =>
      `${name} có ${count(rehearsals, "buổi tập")} sắp tới.`,

    done: ({ name }) => `Đã đưa ${name} ra khỏi chương trình.`,
    toFill: (places) =>
      places === 0
        ? "Vị trí nào cũng có người"
        : `${count(places, "vị trí")} cần người thay`,
    fillHowTo:
      "Chọn người thay. Vị trí nào chưa có người thì chọn sau cũng được.",
    tellThem: "Lossify không tự báo cho ai, nên bạn cần nhắn tin.",

    removed: ({ name, show }) => `Đã đưa ${name} ra khỏi ${show}`,
    failed: ({ name }) =>
      `Chưa đưa được ${name} ra khỏi chương trình. Thử lại.`,
    stillIn: ({ name }) => `Chưa đưa được ${name} ra khỏi chương trình.`,
    alreadyGone: ({ name }) => `${name} đã ra khỏi chương trình từ trước.`,

    undoing: "Đang hoàn tác…",
    back: ({ name, show }) => `${name} đã trở lại ${show}`,
    partlyBack: ({ name }) => `${name} đã trở lại chương trình`,
    partlyBackWhy: ({ name, songs, rehearsals }) => {
      const changed = `${count(songs, "bài")} thay đổi`
      const moved = `${count(rehearsals, "buổi tập")} bị dời`
      if (songs === 0)
        return `Trong lúc đó có ${moved}, ${name} cần trả lời lại.`
      return rehearsals === 0
        ? `Trong lúc đó có ${changed}. Xem lại phân công của ${name}.`
        : `Trong lúc đó có ${changed} và ${moved}. Xem lại phân công và nhờ ${name} trả lời lại.`
    },
    undoTooLate:
      "Đã quá lâu, không hoàn tác được nữa. Bạn vẫn thêm lại được bằng nút “Thêm người”.",
    undoFailed: ({ name }) => `Chưa đưa ${name} trở lại được. Thử lại.`,
  },

  leave: {
    open: "Rời chương trình",
    question: "Rời chương trình này?",
    action: "Rời chương trình",
    checking: "Đang kiểm tra…",
    checkingWhy: "Đang xem bạn có bài nào…",
    cannotCheck: "Chưa xem được bạn có bài nào. Bạn vẫn rời chương trình được.",
    why: ({ parts, rehearsals }) => {
      const booked = `${count(rehearsals, "buổi tập")} sắp tới`
      if (parts.length === 0)
        return rehearsals > 0
          ? `Bạn sẽ rút khỏi ${booked}.`
          : "Bạn không có bài hay buổi tập nào sắp tới."
      const named = parts
        .slice(0, NAMED_PARTS)
        .map(({ part, song }) => `${part} bài “${song}”`)
      if (parts.length > NAMED_PARTS)
        named.push(`${count(parts.length - NAMED_PARTS, "vị trí")} khác`)
      const taken = `Bạn rời đi thì cần người nhận thay ${all(named)}.`
      return rehearsals > 0 ? `${taken} Bạn cũng rút khỏi ${booked}.` : taken
    },
    pictures: (n) =>
      `Ảnh hậu trường bạn đã chụp vẫn ở lại. Muốn xóa${n === 1 ? "" : " ảnh nào"} thì xóa trước khi rời.`,
    left: ({ show }) => `Bạn đã rời ${show}`,
    failed: "Chưa rời được chương trình. Thử lại.",
  },
}
