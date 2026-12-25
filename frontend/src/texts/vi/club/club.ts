import type { ClubTexts } from "@/texts/en/club"
import { dayInside } from "@/texts/vi/words"

export const club: ClubTexts["club"] = {
  sections: "Các mục của câu lạc bộ",
  forbidden:
    "Mục này dành cho quản trị viên câu lạc bộ và người phụ trách chương trình.",

  inviteLink: {
    copy: "Sao chép link mời",
    works: ({ until }) =>
      `Ai mở link này và đăng nhập là vào được câu lạc bộ. Link dùng được đến ${dayInside(until)}.`,
    notCopied:
      "Đã có link mời, nhưng trình duyệt này không sao chép được. Vào Câu lạc bộ, mở tab Thành viên để sao chép.",
    notReady: "Chưa lấy được link mời. Thử lại.",
  },
}
