import type { CoreTexts } from "@/texts/en/core"
import { say } from "@/texts/say"
import { all } from "@/texts/vi/words"

export const welcome: CoreTexts["welcome"] = {
  tab: "Bắt đầu",
  skip: "Để sau",
  hi: ({ given }) => `Chào ${given}`,
  lead: ({ club }) =>
    say`Bạn đã tham gia ${club}. Trả lời 2 câu hỏi ngắn trước khi bắt đầu.`,
  leadStarting: ({ club }) =>
    say`Bạn vừa tạo ${club}. Trả lời 2 câu hỏi ngắn trước khi bắt đầu.`,

  parts: "Bạn hát hoặc chơi nhạc cụ gì?",
  partsWhy:
    "Chọn tất cả những gì bạn hát hoặc chơi được. Người phụ trách xem mục này khi phân công.",
  partsWhyStarting:
    "Chọn tất cả những gì bạn hát hoặc chơi được. Người phụ trách xem mục này khi phân công.",

  freeTime: "Bạn rảnh lúc nào?",
  freeTimeWhy:
    "Người phụ trách dựa vào đây để xếp lịch tập. Cứ điền đại khái, sửa lúc nào cũng được.",
  freeTimeWhyStarting:
    "Khi bạn xếp lịch tập, Lossify tính cả giờ rảnh của bạn. Cứ điền đại khái, sửa lúc nào cũng được.",

  club: "Bắt đầu với câu lạc bộ",
  clubWhy:
    "Mời thành viên và tạo chương trình đầu tiên. Trang Câu lạc bộ hướng dẫn từng bước.",
  openClub: "Mở câu lạc bộ",
  done: "Tiếp theo",
  shows: (shows) =>
    shows.length > 0
      ? `Bạn đã được thêm vào ${all(shows)}. Xem ở Trang chủ.`
      : "Chương trình của bạn sẽ hiện ở Trang chủ khi người phụ trách thêm bạn vào.",
  songs: "Mở từng bài để nghe bản thu, xem tông và tập theo.",
  rehearsals:
    "Khi có buổi tập mới, trả lời để người phụ trách biết bạn đến được không.",
  toHome: "Về Trang chủ",
}
