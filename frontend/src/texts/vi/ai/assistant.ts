import type { AiToolName } from "@/contracts/ai"
import type { AiTexts } from "@/texts/en/ai"
import type { ReadTool } from "@/texts/en/ai/assistant"
import { say } from "@/texts/say"
import { count, dayShort, when } from "@/texts/vi/words"

const DOING: Record<AiToolName, string> = {
  get_show: "Đang xem chương trình",
  get_my_schedule: "Đang xem bài và lịch tập của bạn",
  list_rehearsals: "Đang xem lịch tập",
  find_times: "Đang tìm giờ nhiều người rảnh",
  check_show: "Đang xem chương trình còn thiếu gì",
  search_songs: "Đang tìm bài trong câu lạc bộ",
  propose_song: "Đang chuẩn bị gợi ý thêm bài",
  propose_move: "Đang chuẩn bị gợi ý đổi thứ tự bài",
  propose_part: "Đang chuẩn bị gợi ý phân công",
  propose_key: "Đang chuẩn bị gợi ý đổi tông",
  propose_rehearsal: "Đang chuẩn bị gợi ý lịch tập",
}
const SEEN: Record<ReadTool, string> = {
  get_show: "chương trình",
  get_my_schedule: "bài và lịch tập của bạn",
  list_rehearsals: "lịch tập",
  find_times: "giờ rảnh",
  check_show: "những gì còn thiếu",
  search_songs: "bài hát của câu lạc bộ",
}

export const assistant: AiTexts["assistant"] = {
  title: "Hỏi",
  quickTitle: "Hỏi nhanh",
  does: "Lossify AI trả lời câu hỏi về chương trình của bạn và gợi ý thay đổi để bạn xem trước.",
  turnOn: "Bật Lossify AI",

  menu: {
    label: "Tùy chọn đoạn chat",
    startNew: "Bắt đầu đoạn chat mới",
    deleteChats: "Xóa tất cả đoạn chat",
    about: "Cách hoạt động",
    settings: "Cài đặt Lossify AI",
  },
  deleteChats: {
    title: "Xóa tất cả đoạn chat với Lossify AI?",
    why: "Các đoạn chat của bạn sẽ bị xóa khỏi Lossify ngay. Bản lưu ở Anthropic thường được xóa trong vòng 30 ngày. Những thay đổi đã áp dụng cho chương trình vẫn giữ nguyên.",
    confirm: "Xóa tất cả",
    done: "Đã xóa tất cả đoạn chat",
    failed: "Chưa xóa được các đoạn chat.",
  },

  questions: {
    practise: "Nên tập bài nào trước?",
    rehearsal: "Buổi tập tới là khi nào?",
    missing: "Chương trình này còn thiếu gì?",
    missingIn: ({ show }) => `${show} còn thiếu gì?`,
    meet: "Khi nào mọi người cùng rảnh 2 tiếng?",
    findTime: "Làm sao để tìm giờ mọi người cùng rảnh?",
  },

  chat: {
    label: "Đoạn chat",
    yours: "đoạn chat",
    notAPerson:
      "Bạn đang chat với AI, không phải người thật. AI có thể sai. Xem lại tên, tông và giờ trước khi làm theo.",
    start: ({ show }) =>
      show ? `Bạn muốn biết gì về ${show}?` : "Bạn muốn biết gì?",
    canChange:
      "Bạn cũng có thể nhờ Lossify AI gợi ý thay đổi, ví dụ “thêm một bài cho chương trình này” hoặc “chuyển bài cuối lên đầu”. Áp dụng hay không là tùy bạn.",
    field: "Tin nhắn cho Lossify AI",
    placeholder: "Hỏi về chương trình của bạn",
    send: "Gửi",
    stop: "Dừng câu trả lời",
    notSent: "Chưa gửi được tin nhắn. Thử lại.",
    hint: ({ left }) => {
      const what =
        "Đừng nhập thông tin về sức khỏe, giấy tờ tùy thân hay ngân hàng."
      if (left === null) return what
      return left === 0
        ? `${what} Hôm nay bạn đã hết lượt dùng.`
        : `${what} Hôm nay bạn còn gửi được ${count(left, "tin nhắn")}.`
    },
  },

  answer: {
    fromYou: "Bạn:",
    fromAi: "Lossify AI:",
    thinking: "Đang soạn câu trả lời",
    doing: (tool) => DOING[tool],
    // Without "và" in front of the last: one of them has it inside.
    lookedAt: (tools) => `Đã xem ${tools.map((tool) => SEEN[tool]).join(", ")}`,
    ended: {
      "too-long":
        "Câu trả lời quá dài nên bị cắt ngang. Thử hỏi từng phần nhỏ hơn.",
      "step-limit": "Câu hỏi này cần quá nhiều bước. Thử một câu đơn giản hơn.",
      refused: "Lossify AI không giúp được việc này.",
      stopped: "Đã dừng.",
      busy: "Lossify AI đang quá tải. Đợi 1 phút rồi thử lại.",
      "spend-limit":
        "Lossify AI đã hết lượt dùng trong tháng này. Mọi thứ khác vẫn dùng được.",
      failed: "Câu trả lời bị ngắt giữa chừng. Thử hỏi lại.",
    },
    report: "Báo cáo câu trả lời",
  },

  suggestion: {
    pending: "Đây là gợi ý. Chọn “Áp dụng” thì mới lưu.",
    change: ({ before, after, faint, spoken, arrow }) =>
      before
        ? say`${spoken("từ ")}${faint(before)}${arrow("sang")}${after}`
        : say`${spoken("trước đó ")}${faint("chưa có")}${arrow("nay là")}${after}`,
    apply: "Áp dụng",
    applying: "Đang áp dụng…",
    discard: "Bỏ qua",
    failed: "Có lỗi nên chưa có gì thay đổi. Thử lại.",
    applied: "Đã áp dụng",
    discarded: "Đã bỏ qua. Không có gì thay đổi.",
    expired: "Gợi ý này đã hết hạn. Hỏi lại để có gợi ý mới.",
  },

  report: {
    title: "Câu trả lời này có vấn đề gì?",
    goesTo:
      "Báo cáo được gửi cho quản trị viên câu lạc bộ, không gửi cho công ty AI.",
    reason: "Lý do",
    reasons: {
      wrong: "Thông tin sai",
      unsafe: "Xúc phạm hoặc không an toàn",
      private: "Lộ thông tin riêng tư",
      other: "Lý do khác",
    },
    withText: "Cho quản trị viên đọc cả câu trả lời này",
    send: "Gửi báo cáo",
    sending: "Đang gửi…",
    done: "Đã gửi. Quản trị viên câu lạc bộ xem được báo cáo của bạn.",
    failed: "Chưa gửi được báo cáo.",
  },

  quick: {
    source: "Câu trả lời lấy từ dữ liệu của câu lạc bộ, không dùng AI.",
    offInClub:
      "Câu lạc bộ đang tắt Lossify AI. Quản trị viên câu lạc bộ có thể bật trong Cài đặt.",

    allReady:
      "Bạn đã chọn “Đã thuộc” cho mọi bài. Không còn bài nào cần tập thêm.",
    noShowAhead: "Chưa cần tập bài nào. Bạn chưa có chương trình nào sắp tới.",
    noSong: ({ inCharge }) =>
      `Bạn chưa có bài nào. ${inCharge ? "Phân công ở mục Setlist của chương trình." : "Người phụ trách sẽ phân công."}`,
    neededOn: ({ day }) => `Buổi ${dayShort(day)}`,

    noRehearsal: "Sắp tới bạn chưa có buổi tập nào.",
    rehearsal: ({ when: w, place, show, bold }) =>
      say`${bold(when(w))}${place && `, ${place}`}. Buổi tập ${show}.`,
    openRehearsals: "Xem lịch tập",

    nothingMissing: ({ show }) =>
      `Không còn việc gì cần làm cho các bài của ${show}.`,
    openLineup: "Mở setlist",

    findTime: "Chọn bài, Lossify tìm giờ nhiều người rảnh nhất.",
    findTimeForMember:
      "Người phụ trách dựa vào giờ rảnh của mọi người để chọn giờ tập. Điền đủ giờ rảnh thì lịch tập ít trùng lúc bạn bận.",
    updateFreeTime: "Điền giờ rảnh",
  },

  mine: {
    does: "Trả lời câu hỏi về chương trình của bạn và gợi ý thay đổi để bạn xem trước.",
    offInClub: "Câu lạc bộ của bạn đang tắt Lossify AI.",
    notYet: "Câu lạc bộ của bạn chưa dùng được Lossify AI.",
    howItWorks: "Cách hoạt động",
    use: "Dùng Lossify AI",
    useWhy:
      "Tin nhắn của bạn được gửi đến một công ty AI ở Mỹ. Bạn có thể tắt bất cứ lúc nào.",
    turnedOff: "Đã tắt Lossify AI",
    leaveOut: "Ẩn thông tin của bạn khỏi Lossify AI",
    leaveOutWhy:
      "Khi người khác dùng AI, thông tin về bạn không được gửi đi. Trong phân công, tên bạn được thay bằng “một thành viên đã chọn ẩn”.",
    leftOut: "Đã ẩn thông tin của bạn khỏi Lossify AI",
    included: "Đã bỏ ẩn thông tin của bạn",
    download: "Tải đoạn chat về",
  },

  club: {
    notYet:
      "Câu lạc bộ chưa dùng được Lossify AI. Người quản lý máy chủ cần bật trước. Không có AI thì mọi thứ khác vẫn dùng được.",
    whatItDoes: "Lossify AI làm gì và gửi đi những gì",
    allow: "Cho câu lạc bộ dùng Lossify AI",
    allowWhy:
      "Mỗi thành viên vẫn tự quyết định có dùng hay không. Trước khi cho phép, xem quy định của trường về việc gửi dữ liệu thành viên ra nước ngoài.",
    allowed: "Thành viên có thể tự bật Lossify AI",
    notAllowed: "Đã tắt Lossify AI cho cả câu lạc bộ",
    reported: "Câu trả lời bị báo cáo",
    // Whoever deletes their chats takes the text back as well.
    textNotShared:
      "Không có nội dung câu trả lời: người báo cáo không chia sẻ, hoặc đã xóa các đoạn chat.",
  },
}
