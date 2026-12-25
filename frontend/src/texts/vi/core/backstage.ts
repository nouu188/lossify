import type { CoreTexts } from "@/texts/en/core"
import { count } from "@/texts/vi/words"

const many = (n: number) => count(n, "ảnh")

const name = "Hậu trường"
const spoken = (show: string | null, what: string) =>
  [name, show, what].filter(Boolean).join(", ")

export const backstage: CoreTexts["backstage"] = {
  name,
  take: "Chụp ảnh",
  choose: "Chọn ảnh có sẵn",

  whole: "Ảnh cho cả chương trình cùng xem",
  count: many,
  fresh: (n) => `${many(n)} mới`,
  waiting: (n) => `${many(n)} đang chờ gửi`,
  tomorrow: (n) => `${many(n)} tự gửi vào ngày mai`,
  stuck: (n) => `${many(n)} không gửi được`,
  hint: "Thêm ảnh sân khấu để lần sau dựng nhanh hơn.",
  ofShow: ({ show, line }) =>
    /^\d/.test(line) ? `${show}, ${line}` : `${show}. ${line}`,
  pile: {
    fresh: ({ n, show }) => spoken(show, `xem ${many(n)} mới`),
    album: ({ n, show }) =>
      spoken(show, n === 1 ? "xem ảnh" : `xem cả ${many(n)}`),
    stuck: ({ n, show }) => spoken(show, `xem ${many(n)} không gửi được`),
  },

  send: "Cho mọi người xem",
  unseen: ({ n, isChosen }) =>
    `Chưa ai thấy ${n > 1 ? many(n) : "ảnh"} bạn vừa ${isChosen ? "chọn" : "chụp"}.`,
  sending: "Đang gửi ảnh…",
  sent: (n) =>
    n > 1
      ? `Mọi người xem được ${many(n)} rồi.`
      : "Mọi người xem được ảnh rồi.",
  waits: (n) =>
    `${n > 1 ? many(n) : "Ảnh"} đang chờ mạng. Bạn mở Lossify khi có mạng là ảnh tự gửi.`,
  full: ({ there, left }) =>
    there > 0
      ? `Mọi người xem được ${many(there)} rồi. ${many(left)} còn lại tự gửi vào ngày mai, khi bạn mở Lossify.`
      : `Hôm nay bạn đã thêm đủ ảnh. ${left > 1 ? many(left) : "Ảnh"} này tự gửi vào ngày mai, khi bạn mở Lossify.`,
  dropped: "Đã bỏ ảnh.",
  gone: "Ảnh này vừa bị xóa.",
  refused: ({ why }) => ["Không gửi được.", why].filter(Boolean).join(" "),
  noRoomHere:
    "Máy này không còn chỗ để giữ ảnh. Chia sẻ hoặc tải ảnh về, có mạng thì thêm sau.",
  see: "Xem ảnh",

  signOut: {
    title: (n) => `Còn ${many(n)} chưa gửi`,
    why: (n) =>
      `Đăng xuất bây giờ thì ${n === 1 ? "ảnh này" : "các ảnh này"} bị xóa khỏi máy.`,
    stay: "Giữ nguyên",
    go: "Đăng xuất",
  },
}
