import type { ShowTexts } from "@/texts/en/show"
import { say } from "@/texts/say"
import { all, count, dayInside, first, of } from "@/texts/vi/words"

const NAMES = 3
const THING = "món đồ"

export const gear: ShowTexts["gear"] = {
  title: "Đồ cần mang",
  what: "danh sách đồ cần mang",
  views: {
    label: "Setlist: bài hoặc đồ cần mang",
    songs: "Bài",
    gear: "Đồ cần mang",
  },

  count: ({ open, things, only }) => {
    if (open === 0) return `${count(things, THING)}.`
    if (only) return `${only} chưa có người mang.`
    return open === things
      ? `Cả ${count(things, THING)} đều chưa có người mang.`
      : say`${of(open, things, THING)} chưa có người mang.`
  },
  here: ({ here, things, only, missing }) => {
    if (here === 0)
      return only
        ? `${only} chưa đến nơi.`
        : `Cả ${count(things, THING)} đều chưa đến nơi.`
    if (here === things)
      return `${only ? `${only} đã có` : `Đã có đủ ${count(things, THING)}`}. Diễn xong, xem lại danh sách để không bỏ quên món nào.`
    // "Còn trống" alone would say that something is still vacant.
    return missing.length > 0
      ? say`Đã có ${of(here, things, THING)}. Còn thiếu ${all(missing)}.`
      : say`Đã có ${of(here, things, THING)}.`
  },

  time: ({ venue, time, day }) =>
    `Mang đến ${venue ? `${venue} ` : ""}trước ${time}${day ? `, ${dayInside(day)}` : ""}.`,
  noTime: "Chưa có giờ mang đến.",
  addTime: "Thêm giờ",
  add: "Thêm đồ",
  chooseByPlayers: "Chọn theo người chơi",
  silent: ({ names }) =>
    `${count(names.length, "người")} chưa trả lời: ${first(names, NAMES)}`,
  dayChanged: "Ngày diễn đã đổi, nên mọi người cần trả lời lại.",
  tellThemWhy: "Lossify không tự báo cho ai, nên bạn cần nhắn tin.",

  yours: "Đồ bạn cần mang",
  others: "Đồ khác",
  used: ({ songs, together }) =>
    `Dùng trong ${count(songs, "bài")}.${together ? ` “${together.song}” cần ${count(together.players, "người chơi")}.` : ""}`,
  nobody: "Chưa có người mang.",
  nobodyDid: "Không ghi ai mang.",
  oneMore: "Cần thêm một người mang.",
  notNeeded: ({ thing }) => `Setlist không còn bài nào cần ${thing}.`,
  wasAt: ({ place }) => `Trước đây có sẵn ở ${place}. Địa điểm đã đổi.`,
  atVenue: "Có sẵn tại chỗ",
  isHere: "Đã có",
  tick: ({ thing }) => `${thing}, đã có`,

  choose: ({ thing }) => `Chọn người mang ${thing}`,
  person: ({ name, carries }) =>
    carries > 0 ? `${name}, mang ${count(carries, THING)}` : name,
  someone: "Chọn người",
  someoneElse: "Người khác",
  another: "Thêm người mang",
  changePeople: "Đổi người mang",
  changePeopleOf: ({ thing }) => `Đổi người mang ${thing}`,
  whoBrings: ({ thing }) => `Ai mang ${thing}?`,
  nobodyFound:
    "Trong chương trình không có ai tên như vậy. Người ngoài chương trình mang đến? Chọn “Có sẵn tại chỗ” và ghi chú ai mang.",
  carries: (things) => `mang ${count(things, THING)}`,
  says: {
    yes: "mang được",
    no: "không mang được",
    none: "chưa trả lời",
  },
  answers: { yes: "Mang được", no: "Không mang được" },
  writeDown: "ghi câu trả lời",

  addNote: "Thêm ghi chú",
  editNote: "Sửa ghi chú",
  remove: "Bỏ khỏi danh sách",
  note: {
    title: ({ thing }) => `Ghi chú cho ${thing}`,
    label: "Ghi chú",
    example: "Ví dụ: 4 sợi, hoặc kèm chân đàn và pedal",
    whoSees: "Mọi người trong chương trình đều thấy.",
  },

  adding: {
    name: "Tên món đồ",
    example: "Ví dụ: Ampli bass",
    typed: "Đồ bạn vừa nhập",
    often: "Thường cần",
    oftenWhy: "Chọn đến đâu thêm đến đó.",
    usual: [
      "Ampli guitar",
      "Dây jack",
      "Micro",
      "Chân micro",
      "Ổ cắm kéo dài",
      "Giá nhạc",
    ],
    onList: ({ thing }) => `Đã thêm ${thing}`,
  },

  when: {
    title: "Mang đến khi nào?",
    rehearsal: ({ day, time }) => `Buổi tập ${dayInside(day)}, ${time}`,
    otherDay: "Ngày khác",
    day: "Ngày",
    time: "Trước mấy giờ?",
    none: "Bỏ giờ này",
    missingDay: "Chọn ngày",
  },

  done: {
    chosen: ({ name, thing }) => `Đã chọn ${name} mang ${thing}`,
    chosenAll: (things) => `Đã chọn người mang ${count(things, THING)}`,
    changed: ({ thing }) => `Đã đổi người mang ${thing}`,
    atVenue: ({ thing }) => `${thing}: có sẵn tại chỗ`,
    notAtVenue: ({ thing }) => `${thing}: không có sẵn tại chỗ`,
    removed: ({ thing }) => `Đã bỏ ${thing} khỏi danh sách`,
    note: ({ thing }) => `Đã lưu ghi chú cho ${thing}`,
    answer: ({ name }) => `Đã ghi câu trả lời của ${name}`,
    time: {
      added: "Đã thêm giờ mang đến",
      changed: "Đã đổi giờ mang đến",
      removed: "Đã bỏ giờ mang đến",
    },
  },
  failed: {
    people: ({ thing }) => `Chưa lưu được người mang ${thing}.`,
    peopleOfAll: "Chưa lưu được người mang.",
    add: ({ thing }) => `Chưa thêm được ${thing}.`,
    other: "Chưa lưu được. Thử lại.",
    undo: "Chưa hoàn tác được.",
  },

  empty: {
    title: "Chưa có món đồ nào",
    forAdmin:
      "Khi setlist có nhạc cụ, danh sách tự hiện ở đây. Ampli, dây hay chân micro thì thêm ngay được.",
    forMember: "Khi setlist có nhạc cụ, bạn xem được ai mang gì ở đây.",
    over: "Không có món đồ nào",
    overWhy: "Chương trình này đã diễn mà không có danh sách trên Lossify.",
  },

  leaving: ({ name, things }) =>
    `${name} đang nhận mang ${all(things)}. Sau đó cần chọn người khác mang.`,
  leavingYou: ({ things }) => `Cần người khác mang ${all(things)}.`,
  notBack: ({ name, things }) =>
    `${name} không còn trong danh sách mang ${count(things, THING)}.`,
}
