import type { ClubTexts } from "@/texts/en/club"
import { say } from "@/texts/say"
import { count, dayInside, dayShort, either, first, of } from "@/texts/vi/words"

const persons = (n: number) => count(n, "người")
const invitations = (n: number) => count(n, "lời mời")
/** “Acoustic Night và 2 chương trình khác” */
const shows = (names: string[]) => first(names, 2, "chương trình")
const emails = (list: string[]) => first(list, 3, "email")
const foldedAway = (n: number) =>
  n > 0 && `${persons(n)} trong số này chưa hiện trong danh sách.`
const skipped: ClubTexts["people"]["byEmail"]["skipped"] = ({
  members,
  invited,
}) =>
  [
    members.length > 0 && `Đã ở trong câu lạc bộ: ${emails(members)}.`,
    invited.length > 0 && `Đã mời từ trước: ${emails(invited)}.`,
  ]
    .filter(Boolean)
    .join(" ")

export const people: ClubTexts["people"] = {
  title: "Thành viên",
  what: "danh sách thành viên",
  whatInvite: "link mời",

  list: {
    title: ({ shown, joined, invited }) => {
      const members =
        shown > 0 && shown < joined
          ? of(shown, joined, "thành viên")
          : count(joined, "thành viên")
      return invited > 0
        ? say`${members}, ${persons(invited)} được mời`
        : members
    },
    search: "Tìm theo tên hoặc nhạc cụ",
    searchEmails: "Tìm theo tên, email hoặc nhạc cụ",
    showOnly: "Lọc thành viên",
    showAll: (n) => `Xem cả ${count(n, "thành viên")}`,
    found: (n) => (n === 0 ? "Không tìm thấy ai" : `Tìm thấy ${persons(n)}`),
    noMatch: ({ search }) => `Không tìm thấy “${search}” trong câu lạc bộ.`,
    noMatchHere: ({ search }) =>
      `Không tìm thấy “${search}” trong danh sách này.`,

    pickSeveral: "Chọn nhiều người",
    pickAll: (n) => (n === 1 ? "Chọn 1 người" : `Chọn cả ${persons(n)}`),
    pickNobody: "Bỏ chọn tất cả",
    stopPicking: "Thôi chọn",
    picked: (n) => (n === 0 ? "Chưa chọn ai" : `Đã chọn ${persons(n)}`),
    addToShow: "Thêm vào chương trình",

    invited: "Đã mời, chưa tham gia",
    invitedText:
      "Có thể thêm vào chương trình ngay. Lossify không gửi email. Nhắn người được mời đăng nhập bằng đúng email ghi ở đây rồi chọn “Tham gia”.",
    invitedTextNoEmails:
      "Có thể thêm vào chương trình ngay. Lossify không gửi email. Nhắn người được mời đăng nhập bằng đúng email đã thêm rồi chọn “Tham gia”.",
  },

  only: {
    noShow: {
      chip: "Chưa có chương trình",
      nobody: "Ai cũng đã có chương trình sắp tới.",
    },
    notInShow: {
      chip: ({ show }) => `Chưa tham gia ${show}`,
      nobody: ({ show }) => `Ai cũng đã tham gia ${show}.`,
    },
    notInYours: {
      chip: "Chưa vào chương trình của bạn",
      nobody: "Ai cũng đã tham gia một chương trình bạn phụ trách.",
    },
    noSong: {
      chip: "Chưa có bài",
      nobody: "Ai cũng đã có bài.",
      nobodyInYours: "Trong chương trình bạn phụ trách, ai cũng đã có bài.",
    },
    noParts: {
      chip: "Chưa chọn giọng hát, nhạc cụ",
      nobody: "Ai cũng đã chọn giọng hát, nhạc cụ.",
    },
    invited: {
      chip: "Đã mời, chưa tham gia",
      nobody: "Ai được mời cũng đã tham gia.",
    },
  },

  person: {
    you: "(bạn)",
    clubAdmin: "Quản trị viên",
    noParts: "Chưa chọn giọng hát, nhạc cụ",
    note: ({ invitedBy, shows: names, noShow }) =>
      [
        invitedBy && `${invitedBy} mời`,
        names.length > 0 && `Tham gia ${shows(names)}`,
        noShow && "Chưa có chương trình nào",
      ]
        .filter(Boolean)
        .join(". "),
    addToShow: ({ wide }) => say`Thêm${wide(" vào chương trình")}`,
    addToShowSpoken: ({ name }) => `Thêm vào chương trình: ${name}`,
    copyEmail: "Sao chép email",
  },
  role: {
    give: "Chọn làm quản trị viên",
    take: "Gỡ quyền quản trị viên",
    given: ({ name }) => `Đã chọn ${name} làm quản trị viên câu lạc bộ`,
    givenMore:
      "Quản trị viên có thể tạo chương trình, mời người mới và sửa cài đặt của câu lạc bộ.",
    taken: ({ name }) => `Đã gỡ quyền quản trị viên của ${name}`,
    failed: "Chưa đổi được quyền. Thử lại.",
  },
  remove: {
    button: "Đưa ra khỏi câu lạc bộ",
    question: ({ name }) => `Đưa ${name} ra khỏi câu lạc bộ?`,
    text: ({ name, linkWorks }) =>
      `${name} cũng ra khỏi mọi chương trình. Phân công, câu trả lời và giờ rảnh của ${name} sẽ bị xóa. Ảnh hậu trường ${name} đã chụp cũng bị xóa, trừ ảnh được giữ lại. ${linkWorks ? "Link mời cũng tắt, nên không vào lại bằng link đó được. " : ""}Không hoàn tác được.`,
    withInvitations: ({ name, n }) =>
      `Thu hồi cả ${n === 1 ? "" : `${n} `}lời mời ${name} đã gửi mà chưa có người nhận`,
    withInvitationsWhy: (n) =>
      `Nếu không, ${n === 1 ? "người này" : "những người này"} vẫn tham gia được, nhưng chỉ là thành viên.`,
    keep: "Giữ nguyên",
    done: ({ name }) => `Đã đưa ${name} ra khỏi câu lạc bộ`,
    doneMore: ({ withdrawn, linkOff }) =>
      [
        withdrawn > 0 && `Đã thu hồi ${invitations(withdrawn)}.`,
        linkOff && "Link mời cũng đã tắt. Bạn có thể tạo link mới ở trang này.",
      ]
        .filter(Boolean)
        .join(" "),
    failed: "Chưa đưa ra khỏi câu lạc bộ được. Thử lại.",
  },
  uninvite: {
    button: "Thu hồi lời mời",
    question: ({ name }) => `Thu hồi lời mời dành cho ${name}?`,
    text: ({ name }) =>
      `${name} sẽ không thấy lời mời khi đăng nhập và cũng ra khỏi những chương trình đã được thêm vào.`,
    keep: "Giữ nguyên",
    done: ({ name }) => `Đã thu hồi lời mời dành cho ${name}`,
    failed: "Chưa thu hồi được lời mời. Thử lại.",
  },
  takeBack: {
    button: (n) => `Thu hồi ${invitations(n)}`,
    question: (n) => `Thu hồi ${invitations(n)}?`,
    text: (n) =>
      `${n === 1 ? "Người này" : "Những người này"} sẽ không thấy lời mời khi đăng nhập và cũng ra khỏi những chương trình đã được thêm vào.`,
    keep: (_n) => "Giữ nguyên",
    done: (n) =>
      n === 0
        ? "Không còn lời mời nào để thu hồi"
        : `Đã thu hồi ${invitations(n)}`,
    failed: "Chưa thu hồi được lời mời. Thử lại.",
  },

  addToShow: {
    title: ({ name }) => `Thêm ${name} vào chương trình`,
    titleMany: (n) => `Thêm ${persons(n)} vào chương trình`,
    text: "Chọn một chương trình. Nếu thêm nhầm, bạn có thể đưa người đó ra ở tab Thành viên của chương trình.",
    noneAhead: "Chưa có chương trình nào sắp tới để thêm vào.",
    alreadyIn: "Đã ở trong chương trình này",
    allAlreadyIn: "Tất cả đã ở trong chương trình này",
    show: ({ date, members, already }) =>
      `${dayShort(date)}, ${persons(members)}${already > 0 ? `, ${persons(already)} vừa chọn đã tham gia` : ""}`,
  },

  invite: {
    works: ({ until, canPost }) =>
      canPost
        ? `Gửi link này vào nhóm chat. Ai mở và đăng nhập là vào được câu lạc bộ, dùng được đến ${dayInside(until)}. Muốn đăng công khai thì chọn “Soạn bài đăng”.`
        : `Gửi link này vào nhóm chat, đừng đăng công khai. Ai mở và đăng nhập là vào được câu lạc bộ, dùng được đến ${dayInside(until)}.`,
    expired: "Link mời đã hết hạn. Tạo link mới rồi gửi vào nhóm chat.",
    off: "Link mời đang tắt. Tạo link mời rồi gửi vào nhóm chat để người mới tự vào.",
    renewAndCopy: "Tạo link mới và sao chép",
    turnOnAndCopy: "Tạo link mời và sao chép",
    change: "Đổi hoặc tắt link mời",
    renew: {
      button: "Đổi link mời",
      question: "Đổi link mời?",
      text: "Link cũ sẽ không dùng được nữa, dù bạn đã gửi ở đâu. Người đã vào câu lạc bộ vẫn ở lại.",
      confirm: "Đổi link mời",
      keep: "Giữ nguyên",
      done: "Đã đổi link mời",
      failed: "Chưa đổi được link mời. Link cũ vẫn dùng được.",
    },
    turnOff: {
      button: "Tắt link mời",
      question: "Tắt link mời?",
      text: "Không ai vào câu lạc bộ bằng link này được nữa. Khi cần, bạn tạo link mới lúc nào cũng được. Người đã vào câu lạc bộ vẫn ở lại.",
      confirm: "Tắt link mời",
      keep: "Giữ nguyên",
      done: "Đã tắt link mời",
      failed: "Chưa tắt được link mời. Link vẫn dùng được.",
    },
    askToTurnOn: ({ admins }) =>
      `Link mời đang tắt. Nhờ ${either(admins)} bật giúp.`,
    askForLink: ({ admins }) =>
      `Còn thiếu ai? Người mới vào câu lạc bộ bằng link mời. Nhờ ${either(admins)} gửi link cho họ.`,
  },

  post: {
    open: "Soạn bài đăng",
    lead: "Người mở link trong bài chỉ gửi đăng ký. Bạn duyệt ở trang này thì họ mới vào câu lạc bộ.",
    text: "Bài đăng",
    off: "Khi bạn sao chép bài, link đăng ký sẽ bật và nằm ở dòng cuối.",
    comments:
      "Lossify không đọc được bình luận, nên ai bình luận vẫn phải đăng ký qua link. Nếu đăng bằng trang Facebook của câu lạc bộ, Meta Business Suite có thể tự nhắn link cho người bình luận.",
    copy: "Sao chép bài đăng",
    copied: "Đã sao chép bài đăng",
    failed: "Chưa lấy được link đăng ký. Thử lại.",
    link: {
      more: "Đổi hoặc tắt link đăng ký",
      copy: "Sao chép link đăng ký",
      renew: {
        button: "Đổi link đăng ký",
        question: "Đổi link đăng ký?",
        text: "Link trong các bài đã đăng sẽ không dùng được nữa, bạn cần sửa lại bài. Người đang chờ vẫn ở trong danh sách.",
        keep: "Giữ nguyên",
        done: "Đã đổi link đăng ký",
        failed: "Chưa đổi được link đăng ký. Link cũ vẫn dùng được.",
      },
      turnOff: {
        button: "Tắt link đăng ký",
        question: "Tắt link đăng ký?",
        text: "Không ai gửi đăng ký mới được cho đến khi bạn bật lại. Người đang chờ vẫn ở trong danh sách.",
        keep: "Giữ nguyên",
        done: "Đã tắt link đăng ký",
        failed: "Chưa tắt được link đăng ký. Link vẫn dùng được.",
      },
    },
  },

  requests: {
    what: "danh sách đăng ký",
    title: (n) => `${persons(n)} đăng ký`,
    accept: "Duyệt",
    acceptSpoken: ({ name }) => `Duyệt đăng ký của ${name}`,
    acceptAll: (n) => `Duyệt cả ${persons(n)}`,
    allQuestion: (n) => `Duyệt cả ${persons(n)}?`,
    allText: ({ folded, marked }) =>
      [
        "Họ vào câu lạc bộ ngay.",
        foldedAway(folded),
        marked > 0 &&
          `Không gồm ${persons(marked)} trùng tên hoặc từng bị đưa ra khỏi câu lạc bộ, bạn duyệt riêng.`,
      ]
        .filter(Boolean)
        .join(" "),
    notNow: "Để sau",
    decline: "Từ chối",
    declineAll: (n) => `Từ chối cả ${persons(n)}`,
    declineQuestion: (n) => `Từ chối cả ${persons(n)}?`,
    declineText: ({ folded }) =>
      ["Họ đăng ký lại được sau khoảng 14 ngày.", foldedAway(folded)]
        .filter(Boolean)
        .join(" "),
    keep: "Giữ nguyên",
    more: "Thao tác khác với các đăng ký này",
    sameName: "Trùng tên với người khác",
    removed: "Từng bị đưa ra khỏi câu lạc bộ",
    showAll: (n) => `Xem cả ${persons(n)}`,
    done: (names) =>
      `Đã duyệt ${names.length === 1 ? names[0] : persons(names.length)}`,
    doneText:
      "Lossify không báo cho thành viên mới. Gửi tin này dưới bài đăng hoặc vào nhóm chat.",
    doneMore:
      "Lossify không báo cho thành viên mới. Tin báo kết quả ở dưới danh sách.",
    copyResult: "Sao chép tin báo kết quả",
    declined: (names) =>
      `Đã từ chối ${names.length === 1 ? names[0] : persons(names.length)}`,
    declinedMore: "Có thể đăng ký lại sau khoảng 14 ngày.",
    changed: (n) => `${persons(n)} đã rút đăng ký hoặc đã có người khác duyệt.`,
    failed: "Chưa trả lời được đăng ký. Thử lại.",
  },

  byEmail: {
    text: "Người được thêm sẽ thấy lời mời khi đăng nhập bằng đúng email này, kể cả khi đang tham gia câu lạc bộ khác. Lossify không gửi email, nên bạn cần báo cho họ.",
    label: "Email",
    example: "linh@gmail.com, minh@gmail.com",
    add: (n) => `Thêm ${persons(n)}`,
    none: "Thêm ít nhất 1 email.",
    misspelled: (words) =>
      `${first(words, 3, "chỗ")} không phải là email. Kiểm tra lại cách viết.`,
    added: (n) => `Đã mời ${persons(n)}`,
    nobodyNew: "Không có email nào mới",
    skipped,
    soFar: ({ added, members, invited }) =>
      [
        `${added > 0 ? `Đã mời ${persons(added)}` : "Không có email nào mới"}.`,
        skipped({ members, invited }),
      ]
        .filter(Boolean)
        .join(" "),
  },
}
