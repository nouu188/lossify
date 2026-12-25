import type { ShowTexts } from "@/texts/en/show"
import { say } from "@/texts/say"
import { count, minutes } from "@/texts/vi/words"

export const setlist: ShowTexts["setlist"] = {
  tab: ({ show }) => `${show}, setlist`,
  what: "setlist",
  print: "In setlist",
  copyAsText: "Sao chép setlist",
  copied: "Đã sao chép setlist",
  empty: {
    title: "Chưa có setlist",
    why: "Khi chương trình có bài trong setlist, bạn xem và in được ở đây.",
  },

  options: {
    open: "Tùy chọn",
    label: "Tùy chọn cho setlist",
    textSize: "Cỡ chữ",
    sizes: { small: "Nhỏ", medium: "Vừa", large: "Lớn" },
    show: "Hiển thị",
    people: "Phân công",
    keys: "Tông",
    tempo: "Tempo",
    notes: "Ghi chú",
  },

  sum: ({ songs, length, end, about }) =>
    about
      ? `${count(songs, "bài")}, khoảng ${minutes(length)}, kết\u00a0thúc khoảng ${end}`
      : `${count(songs, "bài")}, ${minutes(length)}, kết\u00a0thúc lúc ${end}`,
  noLength: ({ songs, each }) =>
    songs === 1
      ? `1 bài chưa có thời lượng, tạm tính ${count(each, "phút")}.`
      : `${count(songs, "bài")} chưa có thời lượng, tạm tính mỗi bài ${count(each, "phút")}.`,

  starts: "Bắt đầu",
  startsAt: ({ time, about, spoken }) =>
    about
      ? say`${spoken("Bắt đầu ")}khoảng ${time}`
      : say`${spoken("Bắt đầu lúc ")}${time}`,
  lengthOf: ({ length, unit }) => say`${unit("dài ")}${length}`,

  byHand: {
    title: "Sao chép setlist",
    why: "Trình duyệt không cho sao chép. Chọn nội dung bên dưới rồi tự sao chép.",
    text: "Setlist dạng chữ",
  },
}
