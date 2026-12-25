import type { CoreTexts } from "@/texts/en/core"
import { count, minutes } from "@/texts/vi/words"

export const shows: CoreTexts["shows"] = {
  noSongs: "Chưa có bài nào",
  noneAhead: "Bạn chưa có chương trình nào sắp tới",
  seeAll: "Xem tất cả chương trình",
  lineup: ({ songs, minutes: long, estimated }) =>
    `${count(songs, "bài")}, ${estimated ? "khoảng " : ""}${minutes(long)}`,
  mine: {
    songs: (songs) => `Bạn có ${count(songs, "bài")}`,
    noSongs: "Bạn chưa có bài nào",
    notInIt: "Bạn không tham gia chương trình này",
    past: (songs) => `Bạn đã diễn ${count(songs, "bài")}`,
  },

  what: "danh sách chương trình",
  nothingAhead: {
    club: "Chưa có chương trình nào sắp tới.",
    yours: "Bạn chưa có chương trình nào sắp tới.",
  },
  past: "Đã diễn",
  pictures: "Xem ảnh",
  picturesOf: ({ show }) => `Xem ảnh của “${show}”`,
  sort: "Lọc ảnh",
  sortOf: ({ show }) => `Lọc ảnh của “${show}”`,
  first: {
    title: "Chưa có chương trình nào",
    text: "Tạo chương trình đầu tiên, rồi thêm người tham gia.",
  },
  waiting: {
    title: "Bạn chưa tham gia chương trình nào",
    text: "Khi người phụ trách thêm bạn vào một chương trình, chương trình đó sẽ hiện ở đây.",
  },
}
