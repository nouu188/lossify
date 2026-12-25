import type { CoreTexts } from "@/texts/en/core"
import { say } from "@/texts/say"
import type { SignInFor } from "@/texts/values"

const TO_DO: Record<SignInFor, string> = {
  lossify: "để đăng nhập",
  ask: "để đăng ký, hoặc để xem đã được duyệt chưa",
  join: "để tham gia",
}

export const signIn: CoreTexts["signIn"] = {
  tab: "Đăng nhập",
  title: "Chuẩn bị cho đêm diễn",
  lead: "Đăng nhập để xem bài, tông và lịch tập của bạn.",
  again: "Đăng nhập lại",
  ended: "Bạn cần đăng nhập lại. Những gì vừa nhập vẫn còn trên máy này.",
  startClubLead:
    "Setlist, tông, phân công và lịch tập ở cùng một chỗ. Đăng nhập rồi đặt tên cho câu lạc bộ.",
  signingIn: "Đang đăng nhập…",
  cancelled: "Chưa đăng nhập xong. Thử lại.",
  failed: "Chưa đăng nhập được. Thử lại.",
  full: "Hiện chưa đăng nhập được vì đã hết hạn mức miễn phí của cơ sở dữ liệu. Báo cho người quản lý máy chủ Lossify.",
  notSetUp: "Máy chủ này chưa bật đăng nhập.",
  unreachable: "Chưa kết nối được với Lossify. Kiểm tra mạng rồi thử lại.",
  clubIsHere:
    "Câu lạc bộ của bạn đã có trên Lossify? Mở link mời của câu lạc bộ.",
  newHere: "Lần đầu dùng Lossify? Mở link mời của câu lạc bộ.",
  newHereOrStart: ({ link }) =>
    say`Lần đầu dùng Lossify? Mở link mời của câu lạc bộ, hoặc ${link("tạo câu lạc bộ mới")}.`,
  googleBlocked:
    "Chưa tải được nút đăng nhập của Google. Kiểm tra mạng rồi thử lại. Nếu trình duyệt đang chặn quảng cáo thì cho phép accounts.google.com trên trang này.",
  stuck:
    "Chưa đăng nhập được? Thử lại, hoặc mở link này bằng trình duyệt khác, như Chrome hoặc Safari.",

  inApp: {
    why: ({ app, to }) =>
      `Google không cho đăng nhập bên trong ứng dụng ${app ?? "này"}. Mở trang này bằng trình duyệt ${TO_DO[to]}.`,
    open: "Mở bằng trình duyệt",
    copied: "Đã sao chép. Dán vào Chrome hoặc Safari.",
    byHand: ({ canOpen }) =>
      `${canOpen ? "Không mở được? " : ""}Bấm dấu ba chấm hoặc nút chia sẻ ngay trên trang này rồi chọn mở bằng trình duyệt. Cách khác: sao chép link rồi dán vào Chrome hoặc Safari.`,
  },

  dev: {
    title: "Đăng nhập cho người phát triển",
    lead: "Chỉ dùng khi chạy thử trên máy. Nhập email của tài khoản mẫu hoặc một email mới, rồi nhập mã.",
    email: "Email",
    code: "Mã của người phát triển",
    submit: "Đăng nhập",
  },

  notFound: "Không có trang này",
  broken: {
    fault: "Trang này đang bị lỗi",
    faultWhy:
      "Tải lại trang. Nếu vẫn bị lỗi, báo cho quản trị viên câu lạc bộ.",
    notLoaded: "Chưa tải được trang này",
    notLoadedWhy:
      "Có thể Lossify vừa có bản mới, hoặc mạng đang yếu. Tải lại trang để thử lại. Những gì vừa nhập vẫn còn trên máy này.",
    offline: "Cần có mạng để mở trang này",
    offlineWhy: "Máy đang không có mạng. Khi có mạng lại, trang sẽ tự mở.",
    reload: "Tải lại trang",
    tryAgain: "Thử lại",
  },
}
