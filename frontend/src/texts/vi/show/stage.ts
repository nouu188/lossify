import type { ShowTexts } from "@/texts/en/show"
import { say } from "@/texts/say"
import { all, dayShort, readAs, spokenOf } from "@/texts/vi/words"

export const stage: ShowTexts["stage"] = {
  tab: (show) => `${show}, chế độ sân khấu`,
  turnedTo: ({ number, songs, title }) =>
    `Bài ${spokenOf(number, songs, "bài")}, ${title}`,
  place: ({ number, songs, big }) =>
    readAs(
      say`Bài ${big(String(number))}/${songs}`,
      `Bài ${spokenOf(number, songs, "bài")}`
    ),
  key: ({ key, spoken }) => say`${spoken("Tông: ")}${key}`,
  you: ({ others }) => all(["Bạn", ...others]),
  showBeat: ", hiện máy đếm nhịp",

  lastOfShow: "Bài cuối chương trình",
  yourLast: "Bài cuối của bạn",
  noMore: "Bạn không còn bài nào",
  yourNext: ({ songs, number }) =>
    songs === 1 ? "Bài tới của bạn" : `Bài tới của bạn: bài ${number}`,
  youAreOn: ({ songs, number }) =>
    songs === 1 ? "Bạn lên ngay sau bài này" : `Bạn lên ở bài ${number}`,
  nextSection: (name) => `Tiếp theo: ${name}`,
  next: "Tiếp theo",
  savedCopy: ({ day, time }) =>
    `Bản đã lưu lúc ${time}${day ? `, ${dayShort(day)}` : ""}`,

  exit: "Thoát",
  elapsed: ({ time, spoken }) => say`${spoken("Từ lúc bắt đầu: ")}${time}`,
  startClock: "Bấm giờ",
  stopClock: "Dừng bấm giờ",
  clockStarted: ({ time }) => `Bấm giờ từ ${time}`,

  songs: "Setlist",
  yourParts: ({ parts }) => `Bạn: ${parts.join(", ")}`,
  onlyMine: ({ songs, quiet }) =>
    say`Chỉ xem bài của bạn ${quiet(`(${songs})`)}`,
  screen: "Màn hình",
  dim: "Nền tối",
  colour: "Nền màu",
  fullScreen: "Toàn màn hình",

  backToShow: "Về chương trình",
  empty: {
    title: "Chưa có setlist",
    why: "Khi setlist có bài, mỗi bài là một trang ở đây.",
  },
  notSavedHere:
    "Máy này chưa có bản đã lưu của chương trình. Kiểm tra mạng rồi thử lại.",
}
