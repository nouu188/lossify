import type { ClubTexts } from "@/texts/en/club"
import { all, count } from "@/texts/vi/words"

export const settings: ClubTexts["settings"] = {
  what: "cài đặt của câu lạc bộ",

  nameAndTime: "Tên và múi giờ",
  name: "Tên câu lạc bộ",
  timeZone: ({ zone }) =>
    `${zone}. Mọi ngày giờ trong câu lạc bộ đều theo múi giờ này, nên không đổi được.`,
  rename: {
    title: "Đổi tên câu lạc bộ",
    text: "Thành viên và người mở link mời đều thấy tên này.",
    save: "Lưu tên",
    missing: "Nhập tên câu lạc bộ",
    tooLong: ({ max }) => `Tên câu lạc bộ dài tối đa ${max} ký tự`,
    done: "Đã đổi tên câu lạc bộ",
    failed: "Chưa đổi được tên. Thử lại.",
  },

  parts: {
    title: "Giọng hát và nhạc cụ",
    text: "Thành viên và người phụ trách chọn từ danh sách này. Các trang khác cũng xếp theo thứ tự này.",
    players: (n) => (n === 0 ? "Chưa có ai" : count(n, "người")),
    add: "Thêm",
    remove: "Bỏ khỏi danh sách",
    new: "Giọng hát hoặc nhạc cụ mới",
    examples: "Saxophone, sáo trúc, beatbox",
    failed: "Chưa lưu được danh sách giọng hát và nhạc cụ.",
    removed: ({ part }) => `Đã bỏ ${part} khỏi danh sách`,

    drag: ({ part }) => `Di chuyển ${part}`,
    change: ({ part }) => `Thay đổi ${part}`,
    moveUp: "Chuyển lên",
    moveDown: "Chuyển xuống",
    newName: ({ part }) => `Tên mới của ${part}`,
    renameText: ({ part }) =>
      `Tên chỉ đổi trong danh sách này. Thành viên và bài hát đang có ${part} vẫn ghi tên cũ.`,
    saveName: "Lưu tên",

    names: {
      use: "Đổi sang tên tiếng Việt",
      text: ({ names }) =>
        `Tên được đổi trong cả câu lạc bộ, kể cả ở thành viên và bài hát: ${all(names.map((n) => `${n.from} thành ${n.to}`))}. Những tên khác giữ nguyên.`,
      joining: ({ names }) =>
        `${all(names.map((n) => n.to))} đã có sẵn, nên ${names.length === 1 ? "hai tên" : "mỗi cặp tên"} gộp làm một. Phần này không hoàn tác được.`,
      done: "Đã đổi sang tên tiếng Việt",
      failed: "Chưa đổi được tên.",
    },

    missing: "Nhập tên giọng hát hoặc nhạc cụ.",
    tooLong: ({ max }) => `Tên dài tối đa ${max} ký tự.`,
    twice: ({ part }) => `${part} đã có trong danh sách.`,
    full: ({ max }) =>
      `Danh sách có tối đa ${max} giọng hát và nhạc cụ. Bỏ bớt trước khi thêm.`,

    added: ({ part }) => `Đã thêm ${part}`,
    moved: ({ part, place, all }) =>
      `${part} giờ đứng thứ ${place} trong ${all}`,
    howToDrag:
      "Nhấn phím cách để nhấc lên, phím mũi tên để di chuyển, phím cách lần nữa để đặt xuống, phím Esc để hủy.",
    pickedUp: ({ part }) => `Đã nhấc ${part}`,
    over: ({ part, place }) => `${part}, thứ ${place}`,
    putBack: ({ part }) => `${part} đã về chỗ cũ`,
  },

  inviting: {
    title: "Mời thành viên",
    label: "Cho người phụ trách mời người mới",
    text: "Họ gửi được link mời và thêm được người bằng email, đến khi chương trình của họ diễn xong. Chỉ quản trị viên câu lạc bộ mới bật, tắt, đổi link mời và đưa người ra khỏi câu lạc bộ.",
    on: "Đã cho phép người phụ trách mời người mới",
    off: "Người phụ trách không mời người mới được nữa",
    offMore:
      "Họ có thể vẫn giữ link mời. Đổi link mời nếu không muốn link cũ dùng được nữa.",
    seeLink: "Xem link mời",
  },

  backstage: {
    title: "Ảnh hậu trường",
    label: "Cho mọi người trong chương trình thêm ảnh",
    text: "Khi tắt, chỉ người phụ trách chương trình và quản trị viên câu lạc bộ thêm được. Ảnh đã có vẫn còn.",
    on: "Mọi người trong chương trình thêm được ảnh rồi",
    off: "Từ giờ chỉ người phụ trách và quản trị viên thêm được ảnh",
  },
}
