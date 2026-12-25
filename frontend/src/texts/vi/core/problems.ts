import type { FieldName, ProblemWords } from "@/contracts/problems"
import { number } from "@/texts/vi/words"

const FIELDS: Record<FieldName, string> = {
  "club-name": "tên câu lạc bộ",
  "show-name": "tên chương trình",
  "song-title": "tên bài",
  "section-name": "tên phần",
  "part-name": "tên giọng hát hoặc nhạc cụ",
  "marker-name": "tên đoạn",
  thing: "tên món đồ",
  venue: "địa điểm",
  description: "mô tả",
  artist: "nghệ sĩ",
  notes: "ghi chú",
  note: "ghi chú",
  location: "địa điểm",
  "recording-key": "tông của bản thu",
  key: "tông",
  "key-change": "tông sau khi chuyển",
  "album-name": "tên album ảnh",
  "sort-hint": "cách chọn ảnh",
}
const atStart = (field: FieldName) =>
  FIELDS[field].charAt(0).toUpperCase() + FIELDS[field].slice(1)
/** "2027-01-01" → "1/1" */
const dayAndMonth = (ymd: string) => {
  const [, month, day] = ymd.split("-").map(Number)
  return `${day}/${month}`
}

/** "Chưa … được" where trying again can help, "không … được" where it can't. */
export const problems: ProblemWords = {
  "not-found": "Nội dung này không còn, hoặc bạn không có quyền xem.",
  forbidden: "Bạn không có quyền xem hoặc sửa nội dung này.",
  unreadable: "Chưa gửi được. Tải lại trang rồi thử lại.",
  "too-large": "Nội dung quá dài nên không gửi được. Rút ngắn rồi thử lại.",
  "not-from-here": "Yêu cầu này đã bị chặn. Tải lại trang rồi thử lại.",
  "check-fields": "Kiểm tra lại các ô báo lỗi.",
  "changed-meanwhile": "Có người vừa sửa nội dung này.",
  "already-exists": "Nội dung này đã có rồi.",
  "too-late-to-undo": "Không hoàn tác được nữa.",
  internal: "Lossify đang gặp lỗi. Thử lại sau ít phút.",
  "database-down": "Lossify đang tạm ngừng. Thử lại sau ít phút.",
  "server-waking":
    "Lossify đang khởi động sau một lúc không có người dùng, thường mất khoảng một phút.",
  "database-away": ({ maybeSaved }) =>
    maybeSaved
      ? "Mất kết nối trong lúc lưu. Xem lại thay đổi đã có chưa, rồi mới thử lại."
      : "Lossify chưa kết nối được với dữ liệu. Thử lại sau ít phút.",
  "database-full":
    "Hiện chưa lưu được thay đổi vì đã hết hạn mức miễn phí của cơ sở dữ liệu. Bạn vẫn xem được mọi nội dung. Báo cho người quản lý máy chủ Lossify.",
  "too-many-requests": "Thao tác quá nhanh. Đợi 1 phút rồi thử lại.",
  "too-many-tries": ({ wait }) =>
    `Đã thử quá nhiều lần. Đợi ${number(wait)} phút rồi thử lại.`,
  "too-many-tabs": "Lossify đang mở ở quá nhiều tab. Đóng bớt vài tab.",
  "too-many-people":
    "Đang có quá nhiều người dùng Lossify. Đợi 1 phút rồi thử lại.",
  "changed-a-lot":
    "Bạn đã sửa quá nhiều lần trong 24 giờ qua. Thử lại vào ngày mai.",

  "sign-in": "Bạn cần đăng nhập lại. Những gì vừa nhập vẫn còn trên máy này.",
  "sign-in/dev-off": "Đăng nhập cho người phát triển đang tắt.",
  "sign-in/wrong-code": "Mã này không đúng.",
  "sign-in/google": "Chưa đăng nhập được bằng Google. Thử lại.",
  "sign-in/other-account":
    "Email này đang gắn với một tài khoản Google khác. Hỏi quản trị viên câu lạc bộ.",

  "club/closed":
    "Không tạo được câu lạc bộ mới ở đây. Hỏi người quản lý máy chủ.",
  "club/already-in":
    "Bạn đang tham gia một câu lạc bộ. Rời câu lạc bộ đó trước khi tạo câu lạc bộ mới.",
  "club/not-empty":
    "Câu lạc bộ vẫn còn người khác. Chỉ người cuối cùng mới xóa được.",
  "club/no-room":
    "Máy chủ này không còn chỗ cho câu lạc bộ mới. Hỏi người quản lý máy chủ.",
  "club/no-more-today":
    "Hôm nay không tạo thêm câu lạc bộ được nữa. Thử lại vào ngày mai.",
  "club/full":
    "Câu lạc bộ đã hết chỗ. Nhờ quản trị viên câu lạc bộ sắp xếp giúp.",
  "club/max-people": ({ max }) =>
    `Một câu lạc bộ có tối đa ${number(max)} người. Đưa những người đã nghỉ ra khỏi câu lạc bộ rồi thử lại.`,
  "club/max-invited": ({ max }) =>
    `Đã có ${number(max)} lời mời đang chờ, chưa thêm được nữa. Gửi link mời, hoặc nhờ quản trị viên câu lạc bộ thêm giúp.`,
  "club/max-shows": ({ max }) =>
    `Một câu lạc bộ có tối đa ${number(max)} chương trình. Xóa một chương trình cũ rồi thử lại.`,
  "club/only-admins": "Chỉ quản trị viên câu lạc bộ mới làm được việc này.",
  "club/only-admins-invite":
    "Bạn không mời thêm người vào câu lạc bộ này được. Nhờ quản trị viên câu lạc bộ mời giúp.",
  "club/only-admins-see":
    "Chỉ quản trị viên câu lạc bộ và người phụ trách chương trình mới xem được mục này.",
  "club/only-admins-see-members":
    "Chỉ quản trị viên câu lạc bộ và người phụ trách chương trình sắp tới mới xem được danh sách thành viên.",
  "club/own-role": "Bạn không tự đổi quyền của mình được.",
  "club/last-admin":
    "Bạn là quản trị viên duy nhất. Chọn thêm một quản trị viên rồi thử lại.",
  "invite/expired":
    "Link mời này đã hết hạn. Nhờ quản trị viên câu lạc bộ gửi link mới.",
  "invite/invalid": "Link mời này không còn dùng được.",
  "invite/closed": "Lời mời này không còn dùng được.",
  "request/club-busy": ({ max }) =>
    `Câu lạc bộ đang có ${number(max)} đăng ký chưa duyệt. Thử lại sau vài ngày.`,
  "request/max-open": ({ max }) =>
    `Bạn có tối đa ${number(max)} đăng ký đang chờ. Rút một đăng ký rồi thử lại.`,

  "show/only-admins": "Chỉ người phụ trách chương trình mới làm được việc này.",
  "show/over":
    "Chương trình này đã diễn. Chỉ quản trị viên câu lạc bộ mới làm được việc này.",
  "show/same-name": ({ name }) =>
    `Đã có chương trình tên “${name}”. Đặt tên khác.`,
  "show/own-parts": ({ name }) =>
    `${name} đã tự chọn giọng hát, nhạc cụ, nên chỉ ${name} hoặc quản trị viên câu lạc bộ mới sửa được.`,
  "person/not-here": "Người này không ở trong chương trình này.",

  "song/not-here": "Bài này không còn trong chương trình.",
  "song/exists": ({ title, inLineup, proposedBy }) => {
    if (inLineup) return `“${title}” đã có trong setlist.`
    return proposedBy
      ? `${proposedBy} đã đề xuất “${title}” rồi.`
      : `“${title}” đã có trong Đề xuất.`
  },
  "song/in-lineup": "Bài này đã có trong setlist.",
  "song/not-in-lineup": "Bài này không còn trong setlist.",
  "song/only-admins-add":
    "Chỉ người phụ trách mới thêm thẳng bài vào setlist được.",
  "song/only-admins-cast": "Chỉ người phụ trách mới sửa được phân công.",
  "song/only-admins-lineup":
    "Bài đã có trong setlist thì chỉ người phụ trách mới sửa hoặc xóa được.",
  "song/only-proposer":
    "Chỉ người đề xuất và người phụ trách mới sửa hoặc xóa được bài này.",
  "song/not-on-it": "Bạn chưa được phân công trong bài này.",
  "song/max": ({ max }) =>
    `Một chương trình có tối đa ${number(max)} bài. Xóa bớt bài đề xuất rồi thử lại.`,
  "section/gone": "Phần này không còn nữa.",
  "section/same-name": ({ name }) => `Đã có phần tên “${name}”. Đặt tên khác.`,
  "section/not-empty": ({ name, count }) =>
    `“${name}” còn ${number(count)} bài. Chuyển hoặc bỏ ${count === 1 ? "bài đó" : "các bài đó"} rồi thử lại.`,
  "section/max": ({ max }) =>
    `Một chương trình có tối đa ${number(max)} phần. Xóa bớt phần chưa có bài nào.`,
  "link/site-silent":
    "Chưa đọc được link này vì trang bên đó không trả lời. Thử lại, hoặc tự nhập tên bài.",

  "backstage/not-a-picture": "Lossify không dùng được ảnh này. Thử ảnh khác.",
  "backstage/only-admins":
    "Ở câu lạc bộ này, chỉ người phụ trách chương trình thêm được ảnh hậu trường.",
  "backstage/over": "Chỉ thêm được ảnh đến hai tuần sau buổi diễn.",
  "backstage/max-day": ({ max }) =>
    `Mỗi ngày bạn thêm được tối đa ${number(max)} ảnh. Ngày mai bạn thêm tiếp được.`,
  "backstage/max": ({ max }) =>
    `Mỗi chương trình có tối đa ${number(max)} ảnh hậu trường. Xóa bớt ảnh rồi thử lại.`,
  "backstage/max-kept": ({ max }) =>
    `Mỗi chương trình giữ lại được tối đa ${number(max)} ảnh. Bỏ “Đã giữ lại” ở một ảnh khác rồi thử lại.`,
  "backstage/max-deleted": ({ max }) =>
    `Mỗi ngày bạn xóa được tối đa ${number(max)} ảnh của người khác. Cần xóa thêm thì nhờ người phụ trách chương trình.`,
  "backstage/ended":
    "Các ảnh khác đã tự xóa, nên không bỏ được “Đã giữ lại” nữa. Không cần ảnh này thì xóa ảnh.",
  "backstage/no-room":
    "Hiện không còn chỗ cho ảnh mới. Báo cho người quản lý máy chủ Lossify.",
  "pictures/large-paused": ({ from }) =>
    `Lossify đã gửi gần hết lượng ảnh của tháng này. Ảnh lớn xem lại được từ ngày ${dayAndMonth(from)}.`,
  "pictures/paused": ({ from }) =>
    `Lossify đã gửi hết lượng ảnh của tháng này. Ảnh xem lại được từ ngày ${dayAndMonth(from)}.`,

  "picture/known": "Ảnh này đã có ở đây rồi.",
  "picture/gone": "Ảnh này không còn ở đây nữa.",
  "picture/max": ({ max }) =>
    `Một album ảnh có tối đa ${number(max)} ảnh. Nhiều hơn thì thêm thành album khác.`,
  "album/max": ({ max }) =>
    `Một chương trình có tối đa ${number(max)} album ảnh. Bỏ bớt album cũ rồi thử lại.`,
  "album/gone": "Album ảnh này không còn nữa.",
  "album/sorted":
    "Đã có người lọc ảnh trong album ảnh này. Muốn bỏ thì chọn “Bỏ album ảnh này”.",
  "picture/many-hidden": ({ max }) =>
    `Một chương trình chỉ bỏ được tối đa ${number(max)} ảnh lẻ. Nhiều hơn thì bỏ ảnh trong thư mục trên Drive.`,
  "sort/exists": "Chương trình này đang lọc ảnh rồi.",
  "sort/gone": "Đợt lọc ảnh này đã kết thúc.",
  "sort/needs-key":
    "Lossify chưa đọc được thư mục trên Google Drive. Hỏi người quản lý máy chủ.",

  "rehearsal/exists": "Buổi tập này đã có rồi.",
  "rehearsal/over": "Buổi tập này đã qua, không trả lời được nữa.",
  "rehearsal/not-here": "Buổi tập này không còn nữa.",
  "rehearsal/moved":
    "Buổi tập này đã đổi giờ hoặc địa điểm. Xem lại rồi trả lời.",
  "rehearsal/you-not-called": "Buổi này không có bài của bạn.",
  "rehearsal/not-called": "Người này không có bài trong buổi tập này.",
  "rehearsal/max": ({ max }) =>
    `Một chương trình có tối đa ${number(max)} buổi tập. Xóa bớt vài buổi đã qua rồi thử lại.`,
  "poll/set-already": "Giờ tập vừa được chốt. Bạn trả lời ở buổi tập.",
  "poll/over": "Buổi tập này đã có giờ, không chọn giờ khác nữa.",
  "poll/time-gone": "Giờ này vừa thay đổi hoặc bị bỏ. Bạn xem lại danh sách.",
  "poll/last-time":
    "Đây là khung giờ duy nhất. Thêm khung giờ khác rồi bỏ khung giờ này.",
  "poll/max-times": ({ max }) => `Mỗi buổi có tối đa ${max} khung giờ để chọn.`,
  "poll/full": "Buổi này đã đủ số khung giờ đề xuất.",
  "poll/not-your-time": "Chỉ người phụ trách và người đề xuất bỏ được giờ này.",
  "poll/others-answered":
    "Đã có người trả lời giờ này. Nếu không đến được, bạn đổi câu trả lời.",
  "poll/someone-missing":
    "Bạn chốt được giờ này khi mọi người đã trả lời và không ai vắng.",
  "poll/ask-admin": "Chỉ người phụ trách chốt được giờ này.",
  "poll/own-word": ({ name }) => `${name} đã tự trả lời giờ này.`,
  "poll/answer-first": "Trước hết, chọn “Đến muộn” hoặc “Không đến được”.",
  "poll/decided":
    "Giờ tập đã được quyết định. Nếu không hợp, bạn nhắn người phụ trách.",
  "poll/present-time": "Đây là giờ tập hiện tại.",
  "poll/after-show": "Giờ này sau buổi diễn.",
  "poll/past-midnight":
    "Buổi tập phải kết thúc trong ngày, muộn nhất lúc 24:00.",
  "poll/max": ({ max }) =>
    `Mỗi chương trình có tối đa ${max} buổi đang chọn giờ. Chốt hoặc hủy bớt một buổi rồi thử lại.`,
  "free-time/max": ({ max }) =>
    `Mỗi người có tối đa ${number(max)} khoảng giờ rảnh. Xóa bớt, hoặc gộp thành những khoảng dài hơn.`,
  "free-time/only-admins":
    "Chỉ quản trị viên câu lạc bộ và người phụ trách chương trình sắp diễn của người này mới điền giúp được.",

  "gear/on-list": ({ thing }) => `Danh sách đã có ${thing}.`,
  "gear/gone": ({ thing }) => `${thing} không còn trong danh sách.`,
  "gear/taken": ({ name, thing }) => `${name} đã nhận mang ${thing}.`,
  "gear/there": ({ thing }) => `${thing} đã có sẵn, không cần mang thêm.`,
  "gear/not-asked": ({ thing }) =>
    `Bạn không còn trong danh sách mang ${thing}.`,
  "gear/not-theirs": ({ thing }) => `Người này không còn nhận mang ${thing}.`,
  "gear/moved": "Ngày diễn hoặc địa điểm đã đổi. Xem lại rồi thử lại.",
  "gear/not-in-show": "Chỉ người trong chương trình mới nhận mang đồ được.",
  "gear/over": "Chương trình này đã diễn.",
  "gear/not-yet": ({ thing }) =>
    `Chưa đến ngày mang đồ, nên chưa ghi ${thing} đã có được.`,
  "gear/max": ({ max }) =>
    `Danh sách có tối đa ${number(max)} món đồ. Bỏ bớt một món rồi thêm.`,

  "ai/busy": "Lossify AI đang trả lời tin nhắn trước. Đợi xong rồi gửi tiếp.",
  "ai/not-on-server":
    "Máy chủ này chưa có Lossify AI. Mọi thứ khác vẫn dùng được.",
  "ai/not-for-club":
    "Câu lạc bộ này chưa có Lossify AI. Mọi thứ khác vẫn dùng được.",
  "ai/not-for-club-yet":
    "Câu lạc bộ này chưa dùng được Lossify AI. Người quản lý máy chủ cần bật trước.",
  "ai/off":
    "Câu lạc bộ đang tắt Lossify AI. Quản trị viên câu lạc bộ có thể bật lại trong Cài đặt.",
  "ai/consent":
    "Trước khi hỏi, bạn cần đọc và đồng ý cách Lossify AI dùng dữ liệu.",
  "ai/max-today": ({ max }) =>
    `Bạn đã dùng hết ${number(max)} tin nhắn của hôm nay. Qua nửa đêm là hỏi tiếp được.`,
  "ai/budget":
    "Lossify AI đã hết lượt dùng trong tháng này. Mọi thứ khác vẫn dùng được.",
  "ai/share": ({ from }) =>
    `Bạn đã hết lượt dùng Lossify AI trong tháng này. Người khác vẫn dùng được, còn bạn dùng lại được từ ngày ${dayAndMonth(from)}.`,
  "ai/answer-gone": "Câu trả lời này không còn nữa.",
  "ai/suggestion-gone": "Gợi ý này không còn nữa.",
  "ai/applying": "Gợi ý này đang được áp dụng.",
  "ai/applied": "Bạn đã áp dụng gợi ý này rồi.",
  "ai/closed": "Gợi ý này không dùng được nữa. Hỏi lại để có gợi ý mới.",
  "ai/expired": ({ wait }) =>
    `Gợi ý này đã hết hạn sau ${number(wait)} phút. Hỏi lại để có gợi ý mới.`,
  "ai/song-exists": "Bài này đã có trong chương trình.",
  "ai/show-changed":
    "Chương trình đã thay đổi sau gợi ý này, nên chưa áp dụng gì. Hỏi lại để có gợi ý mới.",

  "field/wrong": "Kiểm tra lại ô này",
  "field/missing": ({ field }) => `Nhập ${FIELDS[field]}`,
  "field/too-long": ({ field, max }) =>
    `${atStart(field)} dài tối đa ${number(max)} ký tự`,
  "link/too-long": ({ max }) => `Link dài tối đa ${number(max)} ký tự`,
  "link/no-http": "Nhập link bắt đầu bằng http:// hoặc https://",
  "link/hidden": "Không rõ link này dẫn đến đâu. Sao chép lại link.",
  "link/other-site":
    "Lossify chỉ đọc được link của một bài trên YouTube, SoundCloud hoặc Spotify. Bạn vẫn tự nhập tên bài được.",
  "link/not-public":
    "Không đọc được link này. Bản thu có thể ở chế độ riêng tư hoặc đã bị gỡ. Bạn vẫn tự nhập tên bài được.",
  "link/not-drive":
    "Đây không phải link tới ảnh hoặc thư mục trên Google Drive.",
  "link/google-photos":
    "Lossify không hiện được album Google Photos. Đưa ảnh vào một thư mục trên Google Drive rồi dán link thư mục đó.",
  "picture/none": "Dán link Google Drive",
  "email/missing": "Nhập email",
  "email/wrong": "Kiểm tra lại email này",
  "email/none": "Thêm ít nhất 1 email",
  "email/max": ({ max }) => `Mỗi lần thêm được tối đa ${number(max)} email`,
  "dev-code/missing": "Nhập mã của người phát triển",
  "part/none": "Giữ lại ít nhất 1 giọng hát hoặc nhạc cụ",
  "part/twice": "Tên này đã có trong danh sách",
  "part/listed-twice": "Bỏ giọng hát hoặc nhạc cụ bị trùng",
  "part/max": ({ max }) => `Một bài có tối đa ${number(max)} vị trí`,
  "marker/max": ({ max }) => `Một bài có tối đa ${number(max)} đoạn`,
  "time-zone/unknown": "Chọn một múi giờ trong danh sách",
  "person/none": "Chọn ít nhất 1 người",
  "person/twice": "Có người được chọn 2 lần",
  "person/max": ({ max }) => `Một vị trí có tối đa ${number(max)} người`,
  "person/not-in-club": "Người này không ở trong câu lạc bộ",
  "person/not-in-show": "Người này không ở trong chương trình",
  "show/name-taken": "Đã có chương trình tên này",
  "song/none": "Chọn ít nhất 1 bài, hoặc chọn “Cả chương trình”",
  "song/twice": "Có bài được chọn 2 lần",
  "song/not-in-this-lineup": "Bài này không có trong setlist",
  "number/whole": "Nhập số nguyên",
  "tempo/range": ({ min, max }) =>
    `Nhập từ ${number(min)} đến ${number(max)} BPM`,
  "search/short": ({ min }) => `Nhập ít nhất ${number(min)} ký tự`,
  "time/end-first": "Giờ kết thúc phải sau giờ bắt đầu",
  "time/past": "Chọn ngày từ hôm nay trở đi",
  "rehearsal/max-songs": ({ max }) =>
    `Chọn tối đa ${number(max)} bài, hoặc chọn “Cả chương trình”`,
  "rehearsal/no-place": "Nhập địa điểm",
  "rehearsal/no-day": "Chọn ngày",
  "rehearsal/no-start": "Chọn giờ bắt đầu",
  "rehearsal/no-end": "Chọn giờ kết thúc",
  "poll/none": "Chọn ít nhất 1 khung giờ",
  "poll/twice": "Có khung giờ được chọn 2 lần",
  "rehearsal/too-long": ({ max }) =>
    `Một buổi tập dài tối đa ${number(max)} tiếng`,
  "free-time/too-long": ({ max }) =>
    `Một khoảng giờ rảnh dài tối đa ${number(max)} tiếng`,
  "answer/not-yours": "Chỉ người đó mới bỏ được câu trả lời này",
  "answer/only-time": "Chỉ nhập giờ, ví dụ 19:30",
  "gear/after-start": "Chọn giờ trước khi chương trình bắt đầu",
  "gear/max-people": ({ max }) =>
    `Mỗi món đồ có tối đa ${number(max)} người mang`,
  "ai/adults": "Lossify AI dành cho người từ 18 tuổi trở lên",
  "ai/new-text": "Nội dung này đã thay đổi. Đọc lại trước khi đồng ý.",
  "message/missing": "Nhập tin nhắn",
  "message/too-long": ({ max }) => `Tin nhắn dài tối đa ${number(max)} ký tự`,
}
