import type { CoreTexts } from "@/texts/en/core"

export const me: CoreTexts["me"] = {
  roleIn: ({ name, club, isAdmin }) =>
    `${name}, ${isAdmin ? "quản trị viên" : "thành viên"} của ${club}`,
  onThisPage: "Các mục trên trang này",

  freeTimeWhy: "Người phụ trách dựa vào đây để xếp lịch tập.",
  parts: "Bạn hát hoặc chơi nhạc cụ gì?",
  partsWhy:
    "Người phụ trách xem mục này khi phân công. Chọn đến đâu lưu đến đó.",
  partsFailed: "Chưa lưu được lựa chọn của bạn.",
  partsBy: ({ by }) => `Mục này do ${by} chọn giúp. Chưa đúng thì bạn sửa lại.`,
  partsRight: "Đúng rồi",
  look: "Giao diện",

  calendar: {
    title: "Đồng bộ lịch",
    why: "Xem buổi tập và ngày diễn của bạn trong ứng dụng lịch bạn đang dùng.",
    what: "link lịch",
    connect: "Kết nối ứng dụng lịch",
    connecting: "Đang tạo link…",
    connectFailed: "Chưa tạo được link lịch.",
    apple: "iPhone, Mac hoặc Outlook",
    appleAdd: "Thêm vào ứng dụng lịch",
    appleHow: "Ứng dụng lịch sẽ mở ra. Chọn “Đăng ký” (Subscribe).",
    google: "Google Calendar",
    googleOpen:
      "Trên máy tính, mở Google Calendar. Cạnh “Lịch khác”, chọn + rồi chọn “Từ URL”.",
    googlePaste:
      "Dán link rồi chọn “Thêm lịch”. Lịch sẽ hiện cả trên điện thoại.",
    note: "Khi có thay đổi, có thể đến hôm sau ứng dụng lịch mới cập nhật. Ai có link này cũng xem được giờ, địa điểm, ghi chú, các bài và đồ cần mang trong lịch của bạn, nên đừng gửi cho người khác.",
    renew: "Đổi link lịch",
    renewTitle: "Đổi link lịch?",
    renewWhy:
      "Link cũ sẽ không dùng được nữa. Bạn cần thêm link mới vào ứng dụng lịch.",
    renewed: "Đã đổi link lịch",
    renewedHint:
      "Link cũ không dùng được nữa. Thêm link mới vào ứng dụng lịch.",
    turnOff: "Tắt link lịch",
    turnOffTitle: "Tắt link lịch?",
    turnOffWhy:
      "Lịch tập sẽ biến mất khỏi mọi ứng dụng lịch đang dùng link này. Sau này vẫn tạo được link mới.",
    turnedOff: "Đã tắt link lịch",
    keep: "Giữ nguyên",
    changeFailed: "Chưa thay đổi được link lịch.",
  },

  account: {
    title: "Tài khoản",
    loggingOut: "Đang đăng xuất…",
    everywhere: "Đăng xuất khỏi mọi thiết bị",
    everywhereWhen:
      "Dùng khi bạn mất điện thoại hoặc quên đăng xuất trên máy dùng chung.",
    everywhereTitle: "Đăng xuất khỏi mọi thiết bị?",
    everywhereWhy:
      "Bạn sẽ phải đăng nhập lại trên mọi điện thoại và máy tính, kể cả máy này.",
    stayLoggedIn: "Giữ nguyên",
    whatStays:
      "Sau khi bạn rời câu lạc bộ, tên bạn vẫn có trong lịch sử của câu lạc bộ tối đa một năm. Nếu bạn không còn ở câu lạc bộ nào, tài khoản sẽ bị xóa sau 30 ngày, tính từ lúc bạn rời câu lạc bộ cuối cùng hoặc từ lần đăng nhập cuối, lấy mốc muộn hơn. Khi đó tên bạn trong lịch sử cũng bị xóa. Đoạn chat của người khác với Lossify AI có thể còn tên bạn trong 30 ngày sau tin nhắn cuối, câu trả lời bị báo cáo thì trong 180 ngày.",
    pictures:
      "Album ảnh trong chương trình nằm trên Google Drive. Khi bạn xem, trình duyệt tải ảnh thẳng từ Google, Lossify chỉ lưu link. Ảnh hậu trường nằm trên máy chủ của Lossify, chỉ người trong chương trình và quản trị viên câu lạc bộ xem được, và tự xóa 30 ngày sau buổi diễn, trừ ảnh được giữ lại.",
  },

  leave: {
    button: ({ club }) => `Rời ${club ?? "câu lạc bộ"}`,
    title: ({ club }) => `Rời ${club}?`,
    why: "Bạn sẽ rời mọi chương trình của câu lạc bộ này. Phân công, câu trả lời và giờ rảnh cũng bị xóa. Ảnh hậu trường bạn đã chụp cũng bị xóa, trừ ảnh được giữ lại. Muốn vào lại thì cần link mời còn dùng được.",
    confirm: "Rời câu lạc bộ",
    done: ({ club }) => `Bạn đã rời ${club}`,
    failed: "Chưa rời được câu lạc bộ. Thử lại.",

    onlyAdmin: ({ club }) => `Bạn là quản trị viên duy nhất của ${club}`,
    onlyAdminWhy:
      "Trước khi rời câu lạc bộ, chọn thêm một quản trị viên. Muốn xóa câu lạc bộ thì đưa những người khác ra trước, vì chỉ người cuối cùng mới xóa được.",
    chooseAdmin: "Chọn quản trị viên",
  },
  deleteClub: {
    button: ({ club }) => `Xóa ${club ?? "câu lạc bộ"}`,
    title: ({ club }) => `Xóa ${club}?`,
    why: ({ invited }) =>
      `Bạn là thành viên duy nhất. Mọi chương trình, bài hát và buổi tập sẽ bị xóa cùng câu lạc bộ. ${invited ? "Lời mời đang chờ không dùng được nữa. " : ""}Xóa rồi không khôi phục được.`,
    confirm: "Xóa câu lạc bộ",
    keep: "Giữ nguyên",
    done: ({ club }) => `Đã xóa ${club}`,
    failed: "Chưa xóa được câu lạc bộ. Thử lại.",
  },
}
