import type { ShowTexts } from "@/texts/en/show"
import { all } from "@/texts/vi/words"

export const songForm: ShowTexts["songForm"] = {
  heading: "Sửa bài",
  title: "Tên bài",
  artist: "Nghệ sĩ",
  recording: "Bản thu để tập theo",
  recordingLike: "Link YouTube, Spotify hoặc SoundCloud",
  losesParts: "Đổi bản thu thì các đoạn đã chia trong bài này sẽ bị xóa.",
  ourKey: "Tông khi diễn",
  keyChange: "Tông sau khi chuyển",
  recordingKey: "Tông của bản thu",
  lengthWrong: "Nhập phút và giây, ví dụ\u00a04:05",
  tempoWrong: ({ min, max }) => `Nhập số nguyên từ ${min} đến ${max}`,
  noMeter: "Chưa chọn",
  sheetLike: "Link trang nào cũng được",
  cover: "Bìa",

  parts: {
    empty: "Chưa có vị trí nào. Thêm vị trí đầu tiên ở bên dưới.",
    number: (n) => `Vị trí ${n}`,
    name: "Giọng hát hoặc nhạc cụ",
    nameLike: "Guitar 2",
    peopleOn: ({ part }) =>
      part ? `Người nhận ${part}` : "Người nhận vị trí này",
    choosePeople: "Chọn người",
    remove: ({ part, number }) =>
      part ? `${part}: bỏ khỏi bài` : `Bỏ vị trí ${number} khỏi bài`,
    confirm: "Xác nhận bỏ vị trí này khỏi bài",
    question: ({ part, people }) =>
      part
        ? `${all(people)} đang nhận ${part}. Bỏ vị trí này khỏi bài?`
        : `${all(people)} đang ở vị trí này. Bỏ vị trí này khỏi bài?`,
    keep: "Giữ nguyên",
  },

  saved: ({ song }) => `Đã lưu “${song}”`,
  failed: ({ song }) => `Chưa lưu được “${song}”. Những gì bạn nhập vẫn còn.`,
  taken: "Bài này đã có trong chương trình.",
  nameAnother: "Đổi tên bài hoặc nghệ sĩ.",

  leave: "Bỏ những thay đổi chưa lưu",
  leaveQuestion: "Bỏ những thay đổi chưa lưu?",
  goOn: "Sửa tiếp",

  gone: "Bài này vừa bị xóa nên không lưu được nữa. Sao chép những gì bạn nhập nếu cần giữ lại.",
  copyMine: "Sao chép nội dung",
  copied: "Đã sao chép những gì bạn nhập",
  copy: {
    key: ({ key, change }) =>
      `Tông ${key}${change ? `, chuyển sang ${change}` : ""}`,
    part: ({ part, people }) => `${part}: ${people.join(", ") || "chưa có ai"}`,
  },
}
