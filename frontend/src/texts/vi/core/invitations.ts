import type { CoreTexts } from "@/texts/en/core"
import { say } from "@/texts/say"
import { count, dayInside } from "@/texts/vi/words"

const ADMIN = "quản trị viên câu lạc bộ"

export const invitations: CoreTexts["invitations"] = {
  tab: "Lời mời",
  invitedBy: (name) =>
    name === null ? "Bạn được mời tham gia" : `${name} mời bạn tham gia`,
  alreadyIn: "Bạn đã tham gia",
  signedInAs: (email) => `Bạn đang dùng tài khoản ${email}`,

  dead: {
    title: "Link này không còn dùng được",
    expired: "Link mời này đã hết hạn",
    why: (name) =>
      name === null
        ? "Hỏi người đã gửi hoặc đăng link này."
        : `Nhờ ${name} gửi link mới.`,
    expiredMeanwhile: (name) =>
      `Link mời này đã hết hạn. Nhờ ${name ?? ADMIN} gửi link mới.`,
    goOn: "Mở Lossify",
  },
  notLoaded: "Chưa mở được lời mời này. Kiểm tra mạng rồi thử lại.",

  link: {
    open: "Mở Lossify",
    join: "Tham gia",
    deleteOwn: ({ club }) =>
      `Xóa luôn ${club}. Câu lạc bộ này chỉ có mình bạn và chưa có chương trình nào. Xóa rồi không khôi phục được.`,
    ownNotDeleted: ({ club }) =>
      `Chưa xóa được ${club}. Chọn câu lạc bộ đó trong menu tài khoản, rồi thử lại ở mục Cá nhân.`,
    next: "Các bước tiếp theo",
    stepSignIn:
      "Đăng nhập. Câu lạc bộ sẽ thấy tên và ảnh đại diện của bạn, quản trị viên thấy cả email.",
    stepParts: "Chọn giọng hát, nhạc cụ của bạn.",
    stepShow:
      "Người phụ trách thêm bạn vào chương trình. Bài hát và lịch tập sẽ hiện ở Trang chủ.",
  },
  joining: "Đang tham gia…",
  joinFailed: "Chưa tham gia được câu lạc bộ. Thử lại.",

  ask: {
    tab: "Đăng ký tham gia",
    intro: "Đăng ký tham gia",
    send: "Đăng ký tham gia",
    lead: "Câu lạc bộ dùng Lossify để xếp bài và lịch tập. Đăng nhập bằng Google rồi đăng ký, câu lạc bộ sẽ duyệt.",
    partsHint:
      "Chọn tất cả những gì bạn hát hoặc chơi được. Không chọn cũng được.",
    noteLabel: "Để câu lạc bộ nhận ra bạn (nếu cần)",
    noteExample: "Tên trên Facebook, lớp hoặc khóa",
    data: ({ link }) =>
      say`Quản trị viên câu lạc bộ sẽ thấy tên, ảnh đại diện, email của bạn và những gì bạn điền ở đây. Đăng ký không được duyệt sẽ tự xóa sau khoảng 30 ngày. ${link("Quyền riêng tư")}`,
    sending: "Đang gửi…",
    failed: "Chưa gửi được đăng ký. Thử lại.",
    waiting: "Đang chờ câu lạc bộ duyệt",
    waitingWhy:
      "Lossify không gửi email. Mở lại link này bằng trình duyệt để xem đã được duyệt chưa.",
    waitingOnMe:
      "Lossify không gửi email. Khi được duyệt, câu lạc bộ sẽ có trong menu tài khoản của bạn.",
    withdraw: "Rút đăng ký",
    withdrawFrom: ({ club }) => `Rút đăng ký vào ${club}`,
    withdrawing: "Đang rút…",
    withdrawn: "Đã rút đăng ký",
    withdrawFailed: "Chưa rút được đăng ký. Thử lại.",
    declined: ({ day }) =>
      `Câu lạc bộ không nhận đăng ký của bạn lúc này. Nếu có nhầm lẫn, nhắn cho người đăng bài. Bạn đăng ký lại được từ ${dayInside(day)}.`,
    closed: "Câu lạc bộ hiện không nhận đăng ký mới.",
    closedSignIn: "Đã đăng ký rồi thì đăng nhập để xem kết quả.",
  },

  answer: {
    join: "Tham gia",
    joinClub: ({ club }) => `Tham gia ${club}`,
    decline: "Từ chối",
    declineClub: ({ club }) => `Từ chối lời mời của ${club}`,
    joined: ({ club }) => `Bạn đã tham gia ${club}`,
    switchHint: "Muốn đổi câu lạc bộ thì bấm vào ảnh đại diện của bạn.",
    declineTitle: ({ club }) => `Từ chối lời mời của ${club}?`,
    declineWhy:
      "Tên bạn sẽ không còn trong danh sách của câu lạc bộ, và không ai nhận được thông báo. Nếu đổi ý, nhờ câu lạc bộ mời lại.",
    declineConfirm: "Từ chối",
    keep: "Giữ lời mời",
    declined: ({ club }) => `Bạn đã từ chối lời mời của ${club}`,
    declineFailed: "Chưa từ chối được lời mời. Thử lại.",
  },
  invitedYou: ({ name }) => `${name} mời bạn`,
  others: (clubs) =>
    clubs === 1
      ? "Có câu lạc bộ khác mời bạn tham gia"
      : `${count(clubs, "câu lạc bộ")} khác mời bạn tham gia`,
  othersWhy:
    "Bạn có thể tham gia nhiều câu lạc bộ. Câu lạc bộ bạn tham gia sẽ thấy tên và ảnh đại diện của bạn, quản trị viên thấy cả email.",

  noClub: {
    tab: "Chưa có câu lạc bộ",
    title: "Tài khoản này chưa tham gia câu lạc bộ nào",
    several: (clubs) => `${count(clubs, "câu lạc bộ")} mời bạn tham gia`,
    waitingFor: (clubs) =>
      `${count(clubs, "câu lạc bộ")} đang xem đăng ký của bạn`,
    waitingWhy:
      "Lossify không gửi email. Mở lại trang này để xem đã được duyệt chưa.",
    whoSees: (clubs) =>
      clubs === 1
        ? "Khi bạn tham gia, câu lạc bộ sẽ thấy tên và ảnh đại diện của bạn, quản trị viên thấy cả email."
        : "Câu lạc bộ bạn tham gia sẽ thấy tên và ảnh đại diện của bạn, quản trị viên thấy cả email.",
    withLink: "Vào bằng link mời",
    withLinkToo: "Vào bằng link mời",
    withLinkWhy: "Mở link mời của câu lạc bộ, hoặc dán vào đây.",
    linkLabel: "Link mời",
    linkWrong: ({ host }) =>
      `Dán toàn bộ link. Link mời có dạng ${host}/join/…`,
    newClub: "Câu lạc bộ của bạn chưa có trên Lossify?",
    newClubWhy: "Đặt tên, mời thành viên rồi chuẩn bị chương trình đầu tiên.",
    account: ({ email, invited }) =>
      invited
        ? `Bạn đang dùng tài khoản ${email}.`
        : `Bạn đang dùng tài khoản ${email}. Nếu câu lạc bộ đã thêm bạn bằng email khác thì đăng nhập bằng email đó.`,
    otherAccount: "Dùng tài khoản khác",
    signingOut: "Đang đăng xuất…",
  },
}
