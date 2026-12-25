import type { CoreTexts } from "@/texts/en/core"
import { say } from "@/texts/say"

const NOTES: Record<string, string> = {
  C: "Đô",
  D: "Rê",
  E: "Mi",
  F: "Fa",
  G: "Sol",
  A: "La",
  B: "Si",
}

export const music: CoreTexts["music"] = {
  key: "Tông",
  tempo: "Tempo",
  length: "Thời lượng",
  notes: "Ghi chú",
  sheet: "Sheet nhạc hoặc hợp âm",
  cast: "Phân công",
  needsSomeone: "Chưa có người",
  openSheet: "Mở sheet nhạc",
  openWholeSheet: "Mở cả tệp trong Drive",
  previousSong: "Bài trước",
  nextSong: "Bài tiếp theo",
  deleteSong: {
    question: ({ song }) => `Xóa bài “${song}”?`,
    done: ({ song }) => `Đã xóa bài “${song}”`,
    failed: ({ song }) => `Chưa xóa được bài “${song}”.`,
  },

  noKey: "Chưa có tông",
  changesTo: "chuyển sang",
  spokenKey: ({ note, sign, minor, rest }) =>
    [
      NOTES[note],
      sign && (sign === "sharp" ? "thăng" : "giáng"),
      minor ? "thứ" : /^(maj(or)?)?$/.test(rest) && "trưởng",
      /^maj(or)?$/.test(rest) ? "" : rest,
    ]
      .filter(Boolean)
      .join(" "),
  tempoMark: ({ tempo, spoken }) => say`${tempo}${spoken(" nhịp mỗi phút")}`,
  meterMark: ({ meter, spoken }) => say`${spoken("nhịp ")}${meter}`,
  metronomeOn: ({ tempo }) => `Máy đếm nhịp đang chạy, ${tempo}`,
  metronomeOff: "Máy đếm nhịp đã dừng",
}
