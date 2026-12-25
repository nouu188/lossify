import type { ShowTexts } from "@/texts/en/show"
import { say } from "@/texts/say"
import { count, number } from "@/texts/vi/words"

export const practice: ShowTexts["practice"] = {
  title: "Tập bài này",
  play: "Phát",
  pause: "Tạm dừng",
  loading: "Đang tải bản thu…",
  loadingButton: "Đang tải bản thu",
  playFrom: ({ song, provider }) => `Phát ${song} trên ${provider}`,
  onlyYouTube:
    "Lặp lại, đổi tốc độ và chia đoạn chỉ dùng được với bản thu trên YouTube.",
  back: (seconds) => `Tua lại ${count(seconds, "giây")}`,
  forward: (seconds) => `Tua tới ${count(seconds, "giây")}`,
  pausedByScroll: "Đã tạm dừng. YouTube chỉ phát khi video còn trên màn hình.",

  player: ({ song }) => `Trình phát YouTube: ${song}`,
  problems: {
    removed:
      "Video này đã bị xóa hoặc chuyển sang riêng tư. Cần một link khác.",
    onlyThere: "Chủ video này chỉ cho xem trên YouTube.",
    failed: "YouTube không phát được video này ở đây.",
    unreachable:
      "Chưa kết nối được với YouTube. Kiểm tra mạng, hoặc tắt chặn quảng cáo rồi thử lại.",
  },
  opensElsewhere: "Link này mở trong tab mới.",
  noRecording: "Chưa có bản thu.",
  openRecording: "Mở bản thu",
  lookOnYouTube: "Tìm trên YouTube",
  tryAgain: "Thử lại",
  changeLink: "Đổi link",
  addLink: "Thêm link",

  position: "Thời điểm trong bài",
  positionOf: ({ time, length }) => `${time} trong ${length}`,
  speed: "Tốc độ",
  speedIs: (percent) => `Tốc độ, ${number(percent)} phần trăm`,

  repeat: "Lặp lại",
  toHere: "Hết đoạn",
  stopRepeating: "Dừng lặp",
  repeatingFrom: ({ time, strong }) =>
    say`Đang lặp từ ${strong(time)}. Chọn “Hết đoạn” khi đến cuối đoạn.`,
  repeating: ({ part }) => (part ? `Đang lặp ${part}` : "Đang lặp đoạn này"),
  start: {
    label: "Đầu đoạn",
    earlier: "Đầu đoạn sớm hơn",
    later: "Đầu đoạn muộn hơn",
  },
  end: {
    label: "Cuối đoạn",
    earlier: "Cuối đoạn sớm hơn",
    later: "Cuối đoạn muộn hơn",
  },

  parts: "Các đoạn",
  markWhy:
    "Chia đoạn một lần là ai cũng tua thẳng đến Verse hay Điệp khúc, lặp lại được và biết đoạn nào của ai.",
  mark: "Chia đoạn và chọn người",
  marked: "Xong",
  markHere: ({ strong }) =>
    say`${strong("Đoạn nào bắt đầu ở đây?")} Mọi người trong chương trình đều thấy các đoạn bạn chia.`,
  partNames: [
    "Intro",
    "Verse",
    "Pre-chorus",
    "Điệp khúc",
    "Bridge",
    "Solo",
    "Outro",
  ],
  otherName: "Tên khác",
  addPart: "Thêm",
  playToMark: "Phát bài để chia thêm đoạn.",
  peopleOf: ({ part, time, isEmpty }) =>
    `${isEmpty ? "Thêm" : "Đổi"} người nhận ${part} ở ${time}`,
  removePart: ({ part, time }) => `Bỏ ${part} ở ${time}`,
  removedPart: ({ part }) => `Đã bỏ đoạn “${part}”`,
  partsNotSaved: "Chưa lưu được các đoạn.",
}
