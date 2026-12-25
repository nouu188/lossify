import type { Place } from "@/lib/hosting"
import type { CoreTexts } from "@/texts/en/core"

const PLACES: Record<Place, string> = {
  singapore: "Singapore",
  tokyo: "Tokyo, Nhật Bản",
  mumbai: "Mumbai, Ấn Độ",
  ireland: "Ireland",
  frankfurt: "Frankfurt, Đức",
  virginia: "bang Virginia, Mỹ",
  ohio: "bang Ohio, Mỹ",
  oregon: "bang Oregon, Mỹ",
}

export const privacy: CoreTexts["privacy"] = {
  lead: "Lossify lưu gì về bạn, ai xem được và giữ trong bao lâu.",
  stored: {
    title: "Lossify lưu gì",
    list: [
      "Google cung cấp: tên, ảnh đại diện, email và mã tài khoản Google của bạn.",
      "Bạn điền, hoặc người phụ trách điền giúp: giọng hát, nhạc cụ, giờ rảnh, câu trả lời lịch tập, đồ bạn mang đi diễn và bạn có mang được không.",
      "Bạn cung cấp: mức thuộc bài, tông hợp giọng, bài đề xuất bạn thích, ngôn ngữ, link lịch và những gì bạn viết trong Lossify.",
      "Người phụ trách cung cấp: link album ảnh của các chương trình trên Google Drive. Lossify không lưu các ảnh đó.",
      "Bạn cung cấp: ảnh bạn thêm vào Hậu trường, không kèm vị trí và tên máy.",
      "Khi đăng ký tham gia: những gì bạn điền và lúc bạn gửi.",
      "Khi bạn cùng lọc ảnh: các câu trả lời và những ảnh bạn đang xem.",
      "Trên thiết bị của bạn: cookie để giữ đăng nhập, cách hiển thị bạn chọn, setlist để xem trên sân khấu, ảnh hậu trường chưa gửi được (tối đa 7 ngày), những ảnh gốc bạn đã tải và những gì bạn đang nhập, đến khi đóng tab hoặc đăng xuất.",
    ],
  },
  seenBy: {
    title: "Những người xem được",
    list: [
      "Đăng ký tham gia và email: chỉ quản trị viên câu lạc bộ.",
      "Giờ rảnh, câu trả lời lịch tập kèm lý do: chỉ bạn, người phụ trách chương trình của bạn và quản trị viên câu lạc bộ. Khi đang chọn giờ tập, những người tập cùng buổi cũng xem được ai đề xuất giờ nào, ai đến được, và có mấy người đến muộn hoặc không đến được.",
      "Bạn mang gì đi diễn: mọi người trong chương trình đó và quản trị viên câu lạc bộ. Bạn có mang được không: chỉ bạn, người phụ trách chương trình đó và quản trị viên câu lạc bộ.",
      "Tên, ảnh đại diện, giọng hát, nhạc cụ: người phụ trách, quản trị viên và mọi người trong cùng chương trình.",
      "Mức thuộc bài, tông hợp giọng và bài đề xuất bạn thích: mọi người trong cùng chương trình và quản trị viên câu lạc bộ.",
      "Album ảnh của chương trình: mọi người trong chương trình đó và quản trị viên câu lạc bộ. Khi người phụ trách nhờ cả câu lạc bộ lọc ảnh, mọi thành viên câu lạc bộ cũng xem được, mỗi lần khoảng 40 ảnh. Ngoài Lossify, ai có link Google Drive cũng xem được.",
      "Ảnh hậu trường: mọi người trong chương trình và quản trị viên câu lạc bộ. Ảnh được giữ lại: thêm người phụ trách chương trình sau ở cùng địa điểm, không kèm tên. Ai xem được cũng có thể lưu ảnh.",
      "Người quản lý máy chủ đọc được mọi dữ liệu lưu trên đó.",
    ],
  },
  kept: {
    title: "Giữ bao lâu",
    list: [
      "Đăng ký chưa được duyệt: khoảng 30 ngày. Đăng ký bị từ chối: khoảng 14 ngày.",
      "Tài khoản không ở câu lạc bộ nào: 30 ngày, tính từ lúc rời câu lạc bộ cuối cùng hoặc từ lần đăng nhập cuối, lấy mốc muộn hơn. Lâu hơn nếu vẫn còn đăng ký tham gia.",
      "Lý do trong câu trả lời lịch tập: 30 ngày sau buổi tập, hoặc đến khi bạn xóa.",
      "Câu trả lời về các giờ tập chưa được chốt: khoảng 7 ngày sau giờ cuối cùng.",
      "Những ảnh bạn đang xem khi lọc ảnh: tối đa 40 phút sau câu trả lời cuối. Câu trả lời được giữ cùng ảnh, không kèm tên bạn.",
      "Ảnh hậu trường: đến 30 ngày sau buổi diễn, rồi bị xóa hẳn trong 3 ngày. Ảnh được giữ lại: 2 năm.",
      "Lịch sử câu lạc bộ: tối đa một năm.",
      "Đoạn chat với Lossify AI: 30 ngày sau tin nhắn cuối. Câu trả lời bị báo cáo: 180 ngày.",
    ],
  },
  server: {
    title: "Nhật ký máy chủ và bản sao lưu",
    list: [
      "Khi có người đăng nhập hoặc bị từ chối truy cập, máy chủ ghi IP và mã tài khoản để tìm nguyên nhân sự cố.",
      "Chỉ người quản lý máy chủ đọc được. Họ quyết định giữ nhật ký và bản sao lưu bao lâu. Bản sao lưu có thể còn dữ liệu đã xóa.",
    ],
  },
  others: {
    title: "Công ty khác",
    list: [
      "Google: khi bạn đăng nhập, khi trang hiện ảnh đại diện của thành viên và khi bạn xem ảnh hoặc sheet nhạc của chương trình. Khi đó trình duyệt tải ảnh thẳng từ Google Drive, nên Google thấy IP của bạn và tên miền của trang này.",
      "YouTube, Spotify, SoundCloud: khi bạn phát bản thu.",
      "Anthropic, công ty AI ở Mỹ: tin nhắn của bạn, chỉ sau khi bạn đồng ý dùng Lossify AI. Khi người khác trong câu lạc bộ dùng, thông tin về bạn có thể được gửi đi kèm một mã thay cho tên. Bạn có thể chọn ẩn ở mục Cá nhân.",
    ],
  },
  online: ({ server, data }) => [
    "Vercel gửi trang đến máy bạn. Mọi thứ bạn gửi và nhận trên Lossify đều đi qua Vercel, nên công ty này có thể thấy dữ liệu đó và IP của bạn.",
    `Render chạy máy chủ${server ? ` ở ${PLACES[server]}` : ""}. Công ty này có thể thấy mọi dữ liệu đi qua máy chủ.`,
    `Turso giữ cơ sở dữ liệu${data ? ` ở ${PLACES[data]}` : ""}. Mọi dữ liệu Lossify lưu đều nằm ở đó, kể cả ảnh hậu trường.`,
    "Vercel và Render có thể giữ nhật ký truy cập một thời gian, gồm IP và link đã mở. Ai có link lịch riêng hoặc link mời đều mở được.",
  ],
  rights: {
    title: "Quyền của bạn",
    list: [
      "Sửa thông tin hoặc rời câu lạc bộ ở mục Cá nhân.",
      "Rút đăng ký ở trang bạn đã đăng ký hoặc ở mục Cá nhân.",
      "Có bạn trong ảnh hậu trường thì bạn xóa được ngay trong Lossify. Nếu bạn không ở trong chương trình thì nhờ quản trị viên câu lạc bộ.",
      "Muốn xem hoặc xóa toàn bộ dữ liệu của bạn thì liên hệ bên dưới.",
    ],
  },
  contact: {
    title: "Liên hệ",
    clubAdmin: "Quản trị viên câu lạc bộ của bạn.",
  },
}
