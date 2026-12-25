import type { ShowTexts } from "@/texts/en/show"
import { say } from "@/texts/say"
import { count } from "@/texts/vi/words"

export const ideas: ShowTexts["ideas"] = {
  what: "bài đề xuất",
  title: "Bài đề xuất",
  add: "Đề xuất bài",
  empty: "Chưa có bài đề xuất nào",
  emptyWhy: "Đề xuất bài bạn muốn diễn, rồi xem mọi người có thích không.",
  emptyOver: "Không có bài đề xuất nào",
  emptyOverWhy: "Chương trình này đã diễn.",
  hint: "Bấm trái tim ở bài bạn muốn diễn.",
  hintOver: "Những bài này không có trong setlist.",
  order: "Sắp xếp theo",
  mostLiked: "Nhiều lượt thích",
  newest: "Mới nhất",
  find: "Tìm trong bài đề xuất",
  findWhat: "Tìm bài hoặc nghệ sĩ",
  noMatch: ({ find }) => `Không có bài đề xuất nào khớp với “${find}”.`,

  suggestedByYou: "Bạn đề xuất",
  suggestedBy: ({ name }) => `${name ?? "Một thành viên cũ"} đề xuất`,
  listen: ({ song }) => `Nghe ${song}`,
  stop: ({ song }) => `Dừng ${song}`,
  like: ({ song, likes }) =>
    likes > 0
      ? `Thích ${song}, ${count(likes, "người")} thích`
      : `Thích ${song}`,
  likeFailed: "Chưa lưu được lượt thích.",

  delete: "Xóa bài",
  deleteOwn: "Xóa bài",
  deleteOwnOf: ({ song }) => `Xóa bài ${song}`,
  deleteWhy:
    "Đã có người được phân công hoặc thích bài này. Nếu hoàn tác ngay, mọi thứ trở lại như cũ.",
  notBack: ({ song }) => `Chưa khôi phục được “${song}”.`,
  backInIdeas: ({ song }) => `Đã đưa “${song}” về Đề xuất`,

  toLineup: {
    action: "Thêm vào setlist",
    actionOf: ({ song }) => `Thêm vào setlist, bài ${song}`,
    whichSection: "Thêm vào phần nào?",
    noSection: "Cần tạo một phần trong setlist trước",
    alreadyIn: ({ song }) => `“${song}” đã có trong setlist.`,
    gone: "Phần hoặc bài này vừa bị xóa. Đây là danh sách mới nhất.",
    failed: ({ song }) => `Chưa thêm được “${song}” vào setlist.`,
    stillIn: ({ song }) => `Chưa hoàn tác được. “${song}” vẫn ở trong setlist.`,
  },

  added: ({ song, section }) =>
    section
      ? `Đã thêm “${song}” vào “${section}”`
      : `Đã thêm “${song}” vào Đề xuất`,

  search: {
    back: "Quay lại tìm bài",
    label: "Tên bài, hoặc link YouTube, SoundCloud, Spotify",
    clear: "Xóa nội dung",
    hint: "Dán link thì tên bài được điền sẵn.",
    typed: "Nội dung bạn nhập",
    useText: ({ text }) => `Dùng “${text}”`,
    useTextWhy: "Tự nhập các thông tin còn lại",
    useLink: "Dùng link này",
    useLinkWhy: "Tự nhập tên bài",
    fromClub: "Đã có trong câu lạc bộ",
    fromCatalogue: "Tìm thấy trên mạng",
    alreadyHere: ({ artist }) =>
      artist
        ? `${artist}, đã có trong chương trình`
        : "Đã có trong chương trình",
    reading: "Đang đọc tên bài từ link…",
    onlyOutside:
      "Link này không phát được trong Lossify, nhưng mọi người vẫn mở được.",
    notRead: "Chưa đọc được link này.",
    failed: "Chưa tìm được bài. Thử lại sau ít phút, hoặc tự nhập.",
    offline: "Cần có mạng để tìm bài.",
    busy: "Chưa tìm được trên mạng. Đợi 1 phút rồi thử lại.",
    nothing: "Không tìm thấy bài nào. Bạn vẫn dùng được tên vừa nhập.",
    found: (songs) => `Tìm thấy ${count(songs, "bài")}`,
  },

  details: {
    title: "Tên bài",
    artist: "Nghệ sĩ",
    ourKey: "Tông khi diễn",
    ourKeyLike: "ví dụ Am",
    recordingKey: "Tông của bản thu",
    recordingKeyLike: "ví dụ Bm",
    tempoFromBefore: ({ mark }) => say`Tempo ở chương trình trước: ${mark}`,
    link: "Link bản thu",
    linkWrong: "Dán cả link, bắt đầu bằng https://",
    linkPlays: "Phát được ngay trong Lossify.",
    findOnYouTube: "Tìm trên YouTube",
    newTab: "(mở trong tab mới)",
    note: "Ghi chú",
    noteLike: "Vì sao chọn bài này, hoặc nên diễn thế nào",
    where: "Thêm vào đâu?",
    ideas: "Đề xuất, chưa vào setlist",
    submit: ({ section }) => `Thêm vào ${section ?? "Đề xuất"}`,
    submitAndNext: "Thêm rồi tìm bài khác",
    offline: "Không có mạng. Những gì bạn nhập vẫn còn, có mạng thì thử lại.",
    failed: ({ song }) => `Chưa thêm được “${song}”. Thử lại.`,
    duplicate: ({ song, inLineup, name, strong, link }) => {
      const other = say`${link("Mở bài đó")}, hoặc nếu đây là bản khác thì ghi thêm vào tên, ví dụ “${song} (acoustic)”.`
      if (inLineup) return say`${strong(song)} đã có trong setlist. ${other}`
      return name
        ? say`${name} đã đề xuất ${strong(song)} rồi. ${other}`
        : say`${strong(song)} đã có trong Đề xuất. ${other}`
    },
  },

  returned: ({ title }) => `Đã chuyển “${title}” về Đề xuất`,
  returnedFrom: ({ title, rehearsals }) =>
    `Đã chuyển “${title}” về Đề xuất. Bài này bị bỏ khỏi ${count(rehearsals, "buổi tập")}.`,
}
