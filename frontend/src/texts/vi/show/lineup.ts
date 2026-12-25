import type { ShowTexts } from "@/texts/en/show"
import { say, unbroken } from "@/texts/say"
import {
  all,
  atStart,
  count,
  first,
  minutes,
  of,
  spokenOf,
} from "@/texts/vi/words"

type Place = { number: number; section: string } | null
const at = (place: Place) =>
  place ? `bài thứ ${place.number} trong “${place.section}”` : "chưa có chỗ"

const oneOrMany = (songs: string[]) =>
  songs.length === 1 ? `bài “${songs[0]}”` : count(songs.length, "bài")

export const lineup: ShowTexts["lineup"] = {
  what: "setlist",
  length: ({ songs, minutes: long, estimated }) => {
    if (songs === 0) return "Chưa có bài nào"
    if (long === null) return count(songs, "bài")
    return `${count(songs, "bài")}, ${estimated ? "khoảng " : ""}${minutes(long)}`
  },
  timing: ({ time, minutes: long, startsAbout, takesAbout }) =>
    `${startsAbout ? "Khoảng " : ""}${time}, dài ${takesAbout ? "khoảng " : ""}${minutes(long)}`,
  shown: ({ shown, songs }) => spokenOf(shown, songs, "bài"),

  empty: {
    title: "Chưa có setlist",
    why: "Khi có setlist, bạn xem được thứ tự bài ở đây. Trong lúc chờ, bạn có thể đề xuất bài.",
    action: "Xem bài đề xuất",
    past: "Không có setlist",
    pastWhy: "Chương trình này đã diễn mà không có setlist trên Lossify.",
  },

  mine: (songs) => `Bài của bạn (${songs})`,
  layout: "Cách hiển thị",
  asList: "Danh sách",
  asTable: "Bảng phân công",
  reorder: "Đổi thứ tự",
  addSection: "Thêm phần",

  columns: {
    song: "Bài",
    ready: "Đã thuộc",
    actions: "Thao tác",
  },
  // The part first: “bỏ Trống” would sound like leaving it empty.
  removePart: {
    button: ({ part, songs }) =>
      songs === 0
        ? `${part}: đóng cột này`
        : `${part}: bỏ khỏi ${count(songs, "bài")}`,
    closed: ({ part }) => `${part}: đã đóng cột`,
    question: ({ part, songs }) => `${part}: bỏ khỏi ${oneOrMany(songs)}?`,
    why: ({ isTaken, songs, bare }) =>
      [
        isTaken && "Nếu hoàn tác, mọi người trở lại vị trí này.",
        bare.length > 0 &&
          `${songs.length === 1 ? "Bài này" : atStart(oneOrMany(bare))} không có vị trí nào khác nên vẫn tính là chưa đủ người.`,
      ]
        .filter(Boolean)
        .join(" "),
    people: (names) =>
      names.length > 0
        ? `Đang nhận vị trí này: ${all(names)}`
        : "Chưa có người nhận vị trí này.",
    action: ({ songs }) =>
      songs.length === 1
        ? "Bỏ khỏi bài"
        : `Bỏ khỏi ${count(songs.length, "bài")}`,
    done: ({ part, songs }) => `${part}: đã bỏ khỏi ${oneOrMany(songs)}`,
    changed:
      "Có người vừa sửa vị trí này nên chưa bỏ ở bài nào. Đây là phân công mới nhất.",
    gone: ({ part }) =>
      `${part}: trong setlist không còn bài nào có vị trí này.`,
    failed: ({ part, songs }) =>
      `${part}: chưa bỏ được khỏi ${oneOrMany(songs)}.`,
    undoFailed: ({ part }) => `Chưa đưa ${part} trở lại được.`,
  },
  moreParts: (parts) => `Xem thêm ${count(parts, "vị trí")}`,
  readyCell: ({ ready, people }) => of(ready, people),
  ready: ({ ready, people }) => say`Đã thuộc ${of(ready, people)}`,

  you: ({ parts }) => `Bạn: ${parts.map(unbroken).join(", ")}`,
  me: "Bạn",
  nobodyYet: "Chưa có người",
  needs: ({ parts }) =>
    parts.length > 0 ? `Thiếu người: ${parts.join(", ")}` : "Chưa có người",
  needsSpoken: ({ parts, song }) =>
    `${parts.length > 0 ? `Thiếu người: ${parts.join(", ")}` : "Chưa có người"}. Chọn người cho bài ${song}`,
  cell: ({ names, hasPart, part, song }) => {
    if (names.length > 0)
      return `${names.join(", ")}: ${part}, bài ${song}. Đổi người`
    return `${hasPart ? "Chưa có người" : "Thêm người"}: ${part}, bài ${song}`
  },

  menu: {
    label: ({ song }) => `Thao tác khác cho ${song}`,
    earlier: "Chuyển lên",
    later: "Chuyển xuống",
    toSection: "Chuyển sang phần khác",
    endOf: ({ section }) => `Cuối “${section}”`,
    current: "đang ở đây",
    toIdeas: "Chuyển về Đề xuất",
    delete: "Xóa bài",
  },
  moved: ({ song, number, section }) =>
    `Đã chuyển “${song}” thành bài thứ ${number} trong “${section}”`,
  movedUndo: ({ song, number, section }) =>
    `Đã chuyển “${song}” thành bài thứ ${number} trong “${section}”`,
  movedBack: ({ song }) => `Đã chuyển “${song}” về chỗ cũ`,
  movedMeanwhile: ({ song }) =>
    `Setlist vừa thay đổi trong lúc bạn chuyển “${song}”. Đây là thứ tự mới nhất.`,

  drag: {
    someSong: "Bài này",
    handle: ({ song }) => `Di chuyển ${song}`,
    howTo:
      "Nhấn phím cách để nhấc bài lên, phím mũi tên để di chuyển, phím cách lần nữa để đặt xuống, phím Esc để hủy.",
    picked: ({ song, place }) => `Đã nhấc “${song}”, ${at(place)}`,
    over: ({ song, place }) => `“${song}”, ${at(place)}`,
    cancelled: ({ song }) => `“${song}” vẫn ở chỗ cũ`,
  },

  toIdeas: {
    question: ({ song }) => `Chuyển “${song}” về Đề xuất?`,
    why: (rehearsals) =>
      `Bài này cũng bị bỏ khỏi ${count(rehearsals, "buổi tập")} sắp tới.`,
    action: "Chuyển về Đề xuất",
    failed: ({ song }) => `Chưa chuyển được “${song}”.`,
    undoFailed: ({ song }) => `Chưa đưa “${song}” trở lại setlist được.`,
  },
  deleteWhy: (rehearsals) => {
    const lost =
      "Phân công, ghi chú và câu trả lời của mọi người về bài này cũng bị xóa."
    const undo = "Nếu hoàn tác ngay, bài trở lại mục Đề xuất"
    return rehearsals > 0
      ? `${lost} Bài này bị bỏ khỏi ${count(rehearsals, "buổi tập")} sắp tới. ${undo}, nhưng không trở lại lịch tập.`
      : `${lost} ${undo}.`
  },
  delete: "Xóa bài",
  keep: "Giữ nguyên",

  section: {
    empty: "Chưa có bài nào.",
    emptyHowTo: "Chưa có bài nào. Thêm bài hoặc kéo bài vào đây.",
    past: "Không có bài nào.",
    name: "Tên phần",
    example: "Mở màn",
    why: "Chia setlist thành từng phần, ví dụ Mở màn, Acoustic, Encore.",
    added: ({ section }) => `Đã thêm “${section}”`,
    notAdded: "Chưa thêm được phần này.",
    notRenamed: "Chưa đổi được tên phần này.",
    menu: ({ section }) => `Thao tác khác cho ${section}`,
    up: "Chuyển phần này lên",
    down: "Chuyển phần này xuống",
    movedUp: ({ section }) => `Đã chuyển “${section}” lên`,
    movedDown: ({ section }) => `Đã chuyển “${section}” xuống`,
    notMoved: ({ section }) => `Chưa chuyển được “${section}”.`,
    delete: "Xóa phần này",
    deleteFirst: (songs) =>
      `Chuyển ${count(songs, "bài")} trong phần này đi rồi mới xóa được.`,
    deleted: ({ section }) => `Đã xóa “${section}”`,
    notDeleted: ({ section }) => `Chưa xóa được “${section}”.`,
  },

  todo: {
    title: "Việc cần làm",
    showSongs: "Xem bài",
    showAll: "Xem cả setlist",
    more: (n) => `Xem thêm ${count(n, "việc")}`,
    fewer: "Thu gọn",
    seeWho: "Xem danh sách",
  },

  cast: {
    howTo: "Ai hát, ai chơi nhạc cụ gì. Chọn đến đâu lưu đến đó.",
    step: ({ n, of: all }) => say`Bài ${of(n, all)}`,
    stepSpoken: ({ n, of: all, song }) => `Bài ${spokenOf(n, all)}, ${song}`,
    instead: ({ name }) => `Chọn người thay ${name}`,
    theirParts: ({ parts, song }) => `${parts.join(", ")} bài “${song}”`,
    staying: (names) => `Vẫn còn ${first(names, 3)}.`,
    nobody: "Không chọn người thay",
    wholeSong: "Xem phân công cả bài",
    tellThem: "Nhắn người được chọn",
    tellThemWhy: "Lossify không tự báo cho ai, nên bạn cần nhắn tin.",
    nobodyNew: "Không còn ai cần nhắn.",
    gone: ({ song }) =>
      song ? `Bài “${song}” đã bị xóa` : "Bài này đã bị xóa",
    goneWhy: ({ hasNext }) =>
      hasNext
        ? "Có người vừa xóa bài này. Tiếp tục với bài sau."
        : "Có người vừa xóa bài này.",
  },
}
