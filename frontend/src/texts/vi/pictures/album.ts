import type { PicturesTexts } from "@/texts/en/pictures"
import {
  count,
  date,
  dayInside,
  number,
  readAs,
  spokenOf,
} from "@/texts/vi/words"

const many = (n: number) => count(n, "ảnh")

export const backstageAlbum: PicturesTexts["backstageAlbum"] = {
  before: "Lần trước ở đây",
  beforeOf: ({ show, pictures }) => `${show}, ${pictures}`,

  ends: (d) => `Ảnh hậu trường tự xóa ngày ${date(d)}, trừ ảnh được giữ lại.`,
  yours: "Ảnh nào có bạn thì bạn xóa được ngay khi xem toàn màn hình.",
  keptUntil: (d) => `Ảnh được giữ lại ở đây đến tháng ${d.month}/${d.year}.`,
  keptSafe: "Ảnh cần giữ lâu hơn thì tải về.",

  which: "Xem ảnh nào",
  every: "Tất cả",
  kept: "Đã giữ",
  empty: "Chưa có ảnh",
  emptyWhy: "Ảnh chụp lúc tập, lúc thử âm thanh và trong cánh gà sẽ nằm ở đây.",
  rehearsal: (d) => `Buổi tập ${dayInside(d)}`,
  show: (d) => `Buổi diễn ${dayInside(d)}`,
  zip: (n) => (n === 1 ? "Tải ảnh về" : `Tải về cả ${many(n)}`),
  zipped: "Đang tải ảnh về.",
  tookSmall: "Đây là ảnh cỡ nhỏ. Sang tháng sau mới tải được ảnh cỡ lớn.",

  by: ({ who, time }) => `${who}, ${time}`,
  you: "Bạn",
  waiting: "đang chờ gửi",
  stuck: "không gửi được",
  placeNew: ({ at, all }) =>
    readAs(
      `Ảnh mới ${number(at)}/${number(all)}`,
      `Ảnh mới ${spokenOf(at, all)}`
    ),
  tapNext: "Bấm vào ảnh để xem ảnh tiếp theo.",
  seeAll: "Tất cả",
  seeAllSpoken: "Tất cả, xem album ảnh",

  keep: "Giữ lại",
  keeping: "Đã giữ lại",
  keptNow: "Đã giữ lại ảnh này.",
  keptNot: "Ảnh này sẽ tự xóa cùng các ảnh khác.",

  remove: "Xóa ảnh này",
  removeQuestion: "Xóa ảnh này?",
  removeWhy:
    "Có bạn trong ảnh thì bạn xóa được ngay, không cần hỏi ai. Mọi người sẽ không xem được ảnh này nữa, kể cả người chụp.",
  removeNot: "Giữ nguyên",
  removeYes: "Xóa ảnh",
  removed: "Đã xóa ảnh.",
  notRemoved: "Chưa xóa được ảnh. Thử lại.",
  back: "Đã khôi phục ảnh.",
  notShared: "Không chia sẻ được ảnh này. Thử lại.",
  notDownloaded: "Không tải được ảnh này về. Thử lại.",
  failed: "Chưa tải được ảnh này.",
}
