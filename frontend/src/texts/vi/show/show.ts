import { LIMITS } from "@/contracts/constants"
import type { ShowTexts } from "@/texts/en/show"
import { all, countdown, number } from "@/texts/vi/words"

export const show: ShowTexts["show"] = {
  what: "chương trình này",
  tabs: "Các mục của chương trình",
  over: "Đã diễn",
  onStage: (days) => `${countdown(days)} diễn`,
  printSetlist: "In setlist",
  more: "Thao tác khác cho chương trình",
  edit: "Sửa chương trình",
  delete: {
    action: "Xóa chương trình",
    question: ({ show }) => `Xóa chương trình ${show}?`,
    why: "Setlist, bài đề xuất, lịch tập, đồ cần mang, link ảnh và ảnh hậu trường cũng bị xóa. Ảnh trong Google Drive vẫn còn, mọi người vẫn ở trong câu lạc bộ. Xóa rồi không khôi phục được.",
    keep: "Giữ nguyên",
    done: ({ show }) => `Đã xóa chương trình ${show}`,
    failed: ({ show }) => `Chưa xóa được chương trình ${show}.`,
  },

  newParts: (songs) =>
    songs.map(({ title, parts }) => `${all(parts)} bài ${title}`).join("; "),

  form: {
    why: "Thêm bài và thêm người ở bước sau.",
    name: "Tên chương trình",
    unnamed: "Tên chương trình",
    date: "Ngày diễn",
    startTime: "Giờ bắt đầu",
    past: "Thời điểm này đã qua.",
    pastForGood:
      "Thời điểm này đã qua. Lưu rồi thì chỉ quản trị viên câu lạc bộ mới đổi lại được.",
    losesPictures:
      "Ảnh hậu trường cũng sẽ mất, trừ ảnh được giữ lại. Sau ba ngày thì không lấy lại được.",
    askClubAdmin: "Nhờ quản trị viên câu lạc bộ đổi ngày diễn.",
    venue: "Địa điểm",
    description: "Mô tả",
    changeCover: "Đổi bìa",
    keepCover: "Dùng bìa này",
    save: "Lưu",
    create: "Tạo chương trình",
    saved: ({ show }) => `Đã lưu chương trình ${show}`,
    created: ({ show }) => `Đã tạo chương trình ${show}`,
    failed: ({ show }) =>
      `Chưa lưu được chương trình ${show}. Những gì bạn nhập vẫn còn.`,
    wrong: {
      noName: "Nhập tên chương trình",
      longName: `Tên chương trình dài tối đa ${number(LIMITS.nameMax)} ký tự`,
      noDate: "Chọn ngày diễn",
      noTime: "Chọn giờ bắt đầu",
      longVenue: `Địa điểm dài tối đa ${number(LIMITS.venueMax)} ký tự`,
      longDescription: `Mô tả dài tối đa ${number(LIMITS.descriptionMax)} ký tự`,
    },
  },
}
