import type { PicturesTexts } from "@/texts/en/pictures"
import { count } from "@/texts/vi/words"

const many = (n: number) => count(n, "ảnh")

export const camera: PicturesTexts["camera"] = {
  title: ({ show }) => (show ? `Chụp ảnh: ${show}` : "Chụp ảnh"),
  who: ({ show }) =>
    `Mọi người trong ${show ?? "chương trình"} và quản trị viên câu lạc bộ xem được ảnh ở đây.`,
  unseen: ({ show, n }) =>
    `Chưa ai thấy ${n > 1 ? "các ảnh này" : "ảnh này"}. Mọi người trong ${show ?? "chương trình"} và quản trị viên câu lạc bộ sẽ xem được.`,

  asking:
    "Trình duyệt sẽ hỏi có cho Lossify dùng máy ảnh không. Chọn “Cho phép”.",
  blocked:
    "Trình duyệt chưa cho Lossify dùng máy ảnh. Bạn vẫn chụp được bằng ứng dụng máy ảnh của điện thoại.",
  busy: "Ứng dụng khác đang dùng máy ảnh. Bạn vẫn chụp được bằng ứng dụng máy ảnh của điện thoại.",
  none: "Chụp bằng ứng dụng máy ảnh của điện thoại, hoặc chọn ảnh có sẵn.",
  file: "Chọn ảnh có sẵn trong máy này.",

  shutter: "Chụp",
  open: "Mở máy ảnh",
  have: "Ảnh có sẵn",
  haveSpoken: "Ảnh có sẵn, chọn trong máy",
  turn: "Đổi camera",

  shot: "Đã chụp.",
  chose: (n) => `Đã chọn ${many(n)}.`,
  back: "Đã lấy lại ảnh.",
  justShot: "Ảnh vừa chụp",
  chosen: (_n) => "Ảnh từ máy này",
  lookAt: (n) => `Xem ${many(n)}`,
  note: "Ghi chú (nếu cần)",
  keepIt: (d) =>
    `Giữ lại đến tháng ${d.month}/${d.year} cho chương trình sau ở đây`,
  drop: "Bỏ ảnh",
  dropAll: (n) => `Bỏ cả ${many(n)}`,
  share: "Chia sẻ",
  download: "Tải về",
  unusable: (n) => `${many(n)} không dùng được nên không có ở đây.`,
  tooMany: ({ max }) =>
    `Mỗi lần thêm được tối đa ${many(max)}, nên ở đây là ${many(max)} đầu.`,

  visit: (n) => `${many(n)} bạn vừa gửi`,
}
