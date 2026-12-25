import type { CoreTexts } from "@/texts/en/core"

export const frame: CoreTexts["frame"] = {
  skipToContent: "Chuyển đến nội dung chính",
  logo: "Lossify, về Trang chủ",
  pages: "Menu chính",
  sidebar: "Thanh bên",
  collapseSidebar: "Thu gọn thanh bên",
  expandSidebar: "Mở rộng thanh bên",
  comingUp: "Sắp diễn",

  ask: (ai) => (ai === undefined ? "Hỏi" : ai ? "Hỏi AI" : "Hỏi nhanh"),

  yourAccount: "Tài khoản của bạn",
  accountOf: ({ name }) => `${name}, tài khoản của bạn`,
  look: "Giao diện",

  search: {
    open: "Tìm kiếm",
    title: "Tìm trong Lossify",
    label: "Tìm thành viên, chương trình, bài hát và trang",
    placeholder: "Thành viên, chương trình, bài hát",
    searching: "Đang tìm…",
    nothing: ({ search }) => `Không tìm thấy “${search}”.`,
    nothingWhy:
      "Thử tên người, tên chương trình, tên bài hoặc nghệ sĩ. Gõ không dấu cũng được.",
    goTo: "Đi đến",
    club: {
      overview: "Tổng quan câu lạc bộ",
      people: "Thành viên câu lạc bộ",
      charts: "Thống kê câu lạc bộ",
      history: "Lịch sử câu lạc bộ",
      settings: "Cài đặt câu lạc bộ",
    },
    songs: "Bài hát",
    actions: "Thao tác nhanh",
    freeTime: "Điền giờ rảnh",
    post: "Soạn bài đăng",
    useLight: "Dùng giao diện sáng",
    useDark: "Dùng giao diện tối",
  },
}
