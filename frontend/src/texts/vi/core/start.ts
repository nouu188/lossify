import type { CoreTexts } from "@/texts/en/core"
import { say } from "@/texts/say"
import { count } from "@/texts/vi/words"

export const start: CoreTexts["start"] = {
  title: "Tạo câu lạc bộ",
  lead: "Đặt tên trước, rồi mời thành viên và chuẩn bị chương trình đầu tiên.",
  name: "Tên câu lạc bộ",
  zoneHint:
    "Mọi chương trình và buổi tập tính theo múi giờ này. Sau này không đổi được.",
  submit: "Tạo câu lạc bộ",
  starting: "Đang tạo…",
  hint: ({ email, days }) =>
    `Bạn sẽ là quản trị viên, với tài khoản ${email}. Câu lạc bộ sẽ bị xóa nếu chỉ có mình bạn, chưa có chương trình nào và bạn không đăng nhập trong ${count(days, "ngày")}.`,
  done: ({ club }) => `Đã tạo ${club}`,
  failed: "Chưa tạo được câu lạc bộ. Thử lại.",
  notReached: "Kiểm tra mạng rồi thử lại.",

  openClub: "Mở câu lạc bộ",
  leaveFirst: ({ clubs, link }) =>
    say`Muốn tạo câu lạc bộ mới thì cần ${link(clubs > 1 ? "rời các câu lạc bộ đang tham gia" : "rời câu lạc bộ này")} trước.`,

  closed: {
    title: "Máy chủ này không nhận câu lạc bộ mới",
    lead: "Nếu câu lạc bộ của bạn đã có ở đây, mở link mời của câu lạc bộ. Nếu chưa có, hỏi người quản lý máy chủ.",
    haveLink: "Nhập link mời",
    toSignIn: "Đến trang đăng nhập",
  },

  zones: {
    search: "Tìm thành phố hoặc quốc gia",
    none: ({ search }) =>
      `Không tìm thấy “${search}”. Thử tên quốc gia hoặc thành phố lớn nhất.`,
    sameTime: "Những nơi đang cùng giờ",
  },
}
