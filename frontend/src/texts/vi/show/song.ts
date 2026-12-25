import type { ShowTexts } from "@/texts/en/show"
import type { TriedPace } from "@/texts/en/show/song"
import { say } from "@/texts/say"
import { all, atStart, count, first, readAs } from "@/texts/vi/words"

/** "96 BPM", "nhịp 6/8", "96 BPM và nhịp 6/8" */
const pace = ({ tempo, meter }: TriedPace) =>
  all(
    [
      tempo ? `${tempo}\u00a0BPM` : "",
      meter ? `nhịp\u00a0${meter}` : "",
    ].filter(Boolean)
  )
/** 1 → "nửa cung", 2 → "1 cung", 3 → "1 cung rưỡi" */
const steps = (semitones: number) => {
  const [whole, half] = [Math.floor(semitones / 2), semitones % 2 === 1]
  if (whole === 0) return "nửa cung"
  return half ? `${count(whole, "cung")} rưỡi` : count(whole, "cung")
}
const songs = (n: number) => (n === 0 ? "chưa có bài nào" : count(n, "bài"))
const NAMES = 3

export const song: ShowTexts["song"] = {
  what: "bài này",
  buttons: "Bài hát",
  gone: "Bài này không còn trong chương trình",
  goneWhy: "Có thể bài đã bị xóa.",
  backToLineup: "Về setlist",
  place: ({ number, songs, section }) =>
    say`${readAs(`Bài ${number}/${songs}`, `Bài ${number} trong ${count(songs, "bài")}`)}, ${section}`,
  idea: "Bài đề xuất, chưa có trong setlist",

  you: ({ parts }) => `Bạn: ${parts.join(", ")}`,
  howReady:
    "Bạn thuộc bài này chưa? Mọi người trong chương trình đều thấy câu trả lời.",
  shouldWe: "Có nên diễn bài này không?",
  like: "Thích",
  liked: "Đã thích",
  likes: (people) =>
    people === 0
      ? "Chưa có lượt thích nào."
      : `${count(people, "người")} thích bài này.`,

  key: {
    hear: "Nghe tông",
    sameAsRecording: "Cùng tông với bản thu.",
    recordingIn: ({ key, semitones, strong }) =>
      say`Bản thu ở tông ${key}. Diễn ${strong(`${semitones > 0 ? "cao hơn" : "thấp hơn"} ${steps(Math.abs(semitones))}`)}.`,
    capo: ({ fret, shape }) =>
      say`Guitar: kẹp capo ngăn ${fret}, chơi thế ${shape}.`,
    others: ({ keys }) => say`Tông hợp giọng người khác: ${keys}`,
    yours: "Tông hợp giọng bạn",
    findYours: "Tông này có hợp giọng bạn không?",
    lower: "Hạ",
    higher: "Nâng",
    suitsMe: "Tông này hợp",
    saved: (_tone) =>
      "Đã lưu. Mọi người trong chương trình xem được tông hợp giọng bạn.",
    removed: "Đã bỏ tông bạn chọn",
    failed: "Chưa lưu được tông hợp giọng bạn.",
    karaoke: "Tìm bản karaoke ở tông này",
  },

  tempo: {
    unit: () => readAs("BPM", "nhịp mỗi phút"),
    withUnit: (tempo) => readAs(`${tempo} BPM`, `${tempo} nhịp mỗi phút`),
    unknownTapHere: "Chưa có tempo. Vừa nghe bản thu vừa gõ nhịp để tìm tempo.",
    unknownWithRecording:
      "Chưa có tempo. Vừa nghe bản thu vừa gõ nhịp để tìm tempo.",
    unknown: "Chưa có tempo. Vừa hát vừa gõ nhịp để tìm tempo.",
    playAndTap: "Phát và gõ nhịp",
    tap: "Gõ nhịp",
    keepTapping: "Gõ tiếp",
    showPlays: (old) => `Chương trình đang dùng ${pace(old)}.`,
    backTo: (old) => `Quay lại ${pace(old)}`,
    use: (tried) => `Dùng ${pace(tried)} cho chương trình`,
    adminCanSave: (tried) =>
      `Người phụ trách có thể lưu ${pace(tried)} cho mọi người.`,
    saved: ({ song, ...tried }) => `Đã lưu ${pace(tried)} cho “${song}”`,
    failed: "Chưa lưu được tempo.",
    changedByOther: ({ name, ago, ...theirs }) => {
      const who = name ?? "có người"
      const what = pace(theirs)
      const change = what ? `đổi tempo thành ${what}` : "bỏ tempo"
      return `${ago ? `${atStart(ago)}, ${who} ${change}` : `${atStart(who)} vừa ${change}`}. Chọn lần nữa để dùng tempo của bạn.`
    },
  },

  metronome: {
    open: "Mở máy đếm nhịp",
    startIt: "Bật máy đếm nhịp",
    stopIt: "Tắt máy đếm nhịp",
    start: "Bật",
    stop: "Tắt",
    slower: "Chậm hơn",
    faster: "Nhanh hơn",
    sound: "Âm thanh",
    meter: "Nhịp",
    soundRefused:
      "Trình duyệt đang chặn âm thanh nên bạn chỉ thấy nhịp mà không nghe được. Chọn “Tắt” rồi “Bật” để thử lại.",
    threeClicks: ({ meter, beats }) =>
      `Nhịp ${meter} đếm ${beats} phách, mỗi phách kêu 3 lần. Khi gõ nhịp, mỗi phách gõ 1 lần.`,
  },

  cast: {
    empty: "Bài này chưa phân công ai.",
    emptyOver: "Bài này không có phân công.",
    nobodyWas: "Không có ai",
    partOf: ({ part, song }) => say`${part} bài ${song}`,
    change: ({ part, song }) =>
      `Đổi người nhận ${part}${song ? `, bài ${song}` : ""}`,
    choose: ({ part, song, instead }) =>
      instead
        ? `Chọn người nhận ${part} thay ${instead}, bài ${song}`
        : `Chọn người nhận ${part}, bài ${song}`,
    addPart: "Thêm vị trí",

    allInSong: ({ part, another }) =>
      another
        ? `Những người khác có thể nhận ${part} đều đã có trong bài này.`
        : `Những người có thể nhận ${part} đều đã có trong bài này.`,
    nobodyPlays: ({ part, another }) =>
      another
        ? `Chưa ai khác trong chương trình có thể nhận ${part}.`
        : `Chưa ai trong chương trình có thể nhận ${part}.`,
    songs,
    person: ({ name, songs: n }) => `${name}, ${songs(n)}`,
    someoneElse: "Người khác",
    someone: "Chọn người",

    whoIsOn: ({ part }) => (part ? `Ai nhận ${part}?` : "Ai nhận vị trí này?"),
    search: "Tìm người",
    groups: {
      onPart: "Đang nhận",
      canPlay: "Có thể nhận",
      inSong: "Đã có trong bài này",
      others: "Những người khác",
    },
    detail: ({ alsoOn, songs: n }) => {
      if (alsoOn.length > 0) return `Đã nhận ${all(alsoOn)}, ${songs(n)}`
      return n === 0 ? "Chưa có bài nào" : songs(n)
    },
    noSuchName: "Trong chương trình không có ai tên như vậy.",
    onlyFromShow: "Chỉ người trong chương trình mới nhận bài được.",
    addToShow: "Thêm người vào chương trình",
    several: "Chọn nhiều người",
    fromClub: "Trong câu lạc bộ, chưa tham gia chương trình",
    fromClubWhy: ({ part }) =>
      `Có thể nhận ${part}. Chọn để thêm vào chương trình.`,
    nobodyInClub: ({ part, another }) =>
      another
        ? `Trong câu lạc bộ không còn ai khác có thể nhận ${part}.`
        : `Trong câu lạc bộ chưa ai có thể nhận ${part}.`,

    changed: ({ part, song, added, removed }) => {
      const place = `${part} bài “${song}”`
      if (added.length > 0)
        return `${first(added, NAMES)} nhận ${place}${removed.length > 0 ? ` thay ${first(removed, NAMES)}` : ""}`
      if (removed.length > 0)
        return `${first(removed, NAMES)} không nhận ${place} nữa`
      return `Đã thêm ${part} vào “${song}”`
    },
    removePart: "Bỏ vị trí này khỏi bài",
    // The part first: “bỏ Trống” would sound like leaving it empty.
    partRemoved: ({ part, song }) => `${part}: đã bỏ khỏi bài “${song}”`,
    noPartsLeft: "Bài này không còn vị trí nào.",
    partStayed: ({ part, song }) =>
      `Vừa có người nhận ${part} bài “${song}” nên vị trí này vẫn còn trong bài.`,
    partNotRemoved: ({ part, song }) =>
      `${part}: chưa bỏ được khỏi bài “${song}”.`,
    failed: ({ parts, song }) =>
      `Chưa lưu được phân công ${all(parts)} bài “${song}”.`,
    newInShow: ({ name, part, song }) =>
      `Đã thêm ${name} vào chương trình, nhận ${part} bài “${song}”`,
    stillInShow: ({ name }) =>
      `Chưa hoàn tác được. ${name} vẫn ở trong chương trình.`,
    notInShow: ({ name }) => `Chưa thêm được ${name} vào chương trình.`,
  },
}
