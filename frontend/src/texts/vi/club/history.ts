import type { ClubTexts } from "@/texts/en/club"
import type { Name, Piece } from "@/texts/en/club/history"
import { pieces } from "@/texts/say"
import { count } from "@/texts/vi/words"

const somebody = (person: Name | null): Piece => person ?? "một người"
const aShow = (show: Name | null): Piece => show ?? "một chương trình"
const say = pieces<Piece>

/** Everything here is past, so no "đã". */
export const history: ClubTexts["history"] = {
  intro:
    "Những thay đổi trong một năm qua. Không ai sửa hay xóa được danh sách này.",
  empty: "Chưa có thay đổi nào",
  emptyMore:
    "Từ nay, ai tham gia, ai rời đi, chương trình nào thay đổi và ai sửa gì trong câu lạc bộ đều được ghi lại ở đây.",
  showOnly: "Chỉ xem",
  filters: {
    all: "Tất cả",
    people: "Thành viên",
    shows: "Chương trình",
    club: "Câu lạc bộ",
  },
  nothing: {
    people: "Chưa có thay đổi nào về thành viên",
    shows: "Chưa có thay đổi nào về chương trình",
    club: "Chưa có thay đổi nào về câu lạc bộ",
  },
  showEverything: "Xem tất cả",
  what: "lịch sử",
  whatPart: "những thay đổi này",
  whatOlder: "những thay đổi cũ hơn",
  showOlder: "Xem thay đổi cũ hơn",
  olderCame: (n) => `Thêm ${count(n, "thay đổi")} cũ hơn`,
  end: "Đây là tất cả thay đổi trong một năm qua.",
  today: "Hôm nay",
  yesterday: "Hôm qua",

  you: "Bạn",
  formerMember: "Một thành viên cũ",
  joined: ({ who }) => say`${who} tham gia câu lạc bộ`,
  joinedByLink: ({ who }) => say`${who} tham gia bằng link mời`,
  joinedByEmail: ({ who }) => say`${who} tham gia sau khi được mời bằng email`,
  joinedByRequest: ({ who, by }) =>
    by
      ? say`${who} tham gia câu lạc bộ, ${by} duyệt`
      : say`${who} tham gia sau khi được duyệt`,
  invited: ({ who, n }) => say`${who} mời ${count(n, "người")} bằng email`,
  tookBack: ({ who, n }) => say`${who} thu hồi ${count(n, "lời mời")}`,
  declined: ({ who, n }) => say`${who} từ chối ${count(n, "đăng ký")}`,
  left: ({ who }) => say`${who} rời câu lạc bộ`,
  removed: ({ who, person }) =>
    say`${who} đưa ${somebody(person)} ra khỏi câu lạc bộ`,
  adminAdded: ({ who, person }) =>
    say`${who} chọn ${somebody(person)} làm quản trị viên câu lạc bộ`,
  adminRemoved: ({ who, person }) =>
    say`${who} gỡ quyền quản trị viên của ${somebody(person)}`,
  showCreated: ({ who, show }) => say`${who} tạo ${aShow(show)}`,
  showDeleted: ({ who, show }) => say`${who} xóa ${aShow(show)}`,
  showChanged: ({ who, show }) => say`${who} sửa ${aShow(show)}`,
  showRenamed: ({ who, show, from }) =>
    say`${who} đổi tên ${from} thành ${aShow(show)}`,
  showDate: ({ who, show, from, to }) =>
    say`${who} dời ${aShow(show)} từ ${from} sang ${to}`,
  showVenue: ({ who, show, from, to }) =>
    say`${who} đổi địa điểm của ${aShow(show)} từ ${from} sang ${to}`,
  showVenueSet: ({ who, show, to }) =>
    say`${who} chọn địa điểm cho ${aShow(show)}: ${to}`,
  showVenueRemoved: ({ who, show, from }) =>
    say`${who} bỏ địa điểm của ${aShow(show)}, trước đó là ${from}`,
  showAdminAdded: ({ who, person, show }) =>
    say`${who} chọn ${somebody(person)} làm người phụ trách ${aShow(show)}`,
  showAdminRemoved: ({ who, person, show }) =>
    say`${who} gỡ quyền phụ trách của ${somebody(person)} ở ${aShow(show)}`,
  picturesAdded: ({ who, show }) => say`${who} thêm ảnh vào ${aShow(show)}`,
  picturesRemoved: ({ who, show }) => say`${who} bỏ ảnh khỏi ${aShow(show)}`,
  sortStarted: ({ who, show }) =>
    say`${who} nhờ mọi người lọc ảnh của ${aShow(show)}`,
  sortRemoved: ({ who, show }) =>
    say`${who} bỏ kết quả lọc ảnh của ${aShow(show)}`,
  clubStarted: ({ who }) => say`${who} tạo câu lạc bộ`,
  clubRenamed: ({ who, from, to }) =>
    say`${who} đổi tên câu lạc bộ từ ${from} thành ${to}`,
  clubRenamedSomehow: ({ who }) => say`${who} đổi tên câu lạc bộ`,
  partsChanged: ({ who }) => say`${who} sửa danh sách giọng hát và nhạc cụ`,
  partsInVietnamese: ({ who }) =>
    say`${who} đổi tên giọng hát và nhạc cụ sang tiếng Việt`,
  partsInEnglish: ({ who }) =>
    say`${who} đổi tên giọng hát và nhạc cụ sang tiếng Anh`,
  inviteOn: ({ who }) => say`${who} tạo link mời`,
  inviteReset: ({ who }) => say`${who} đổi link mời`,
  inviteOff: ({ who }) => say`${who} tắt link mời`,
  askLinkOn: ({ who }) => say`${who} bật link đăng ký`,
  askLinkReset: ({ who }) => say`${who} đổi link đăng ký`,
  askLinkOff: ({ who }) => say`${who} tắt link đăng ký`,
  showAdminsInviteOn: ({ who }) =>
    say`${who} cho người phụ trách mời người vào câu lạc bộ`,
  showAdminsInviteOff: ({ who }) =>
    say`${who} không cho người phụ trách mời người vào câu lạc bộ nữa`,
  membersPicturesOn: ({ who }) =>
    say`${who} cho mọi người trong chương trình thêm ảnh hậu trường`,
  membersPicturesOff: ({ who }) =>
    say`${who} chỉ để người phụ trách thêm ảnh hậu trường`,
  aiOn: ({ who }) => say`${who} bật Lossify AI cho câu lạc bộ`,
  aiOff: ({ who }) => say`${who} tắt Lossify AI của câu lạc bộ`,

  nameLine: ({ from, to }) => say`Tên: từ ${from} thành ${to}`,
  dateLine: ({ from, to }) => say`Ngày diễn: từ ${from} sang ${to}`,
  venueLine: ({ from, to }) => {
    if (!to) return say`Địa điểm: đã bỏ, trước đó là ${from ?? ""}`
    return from
      ? say`Địa điểm: từ ${from} sang ${to}`
      : say`Địa điểm: ${to}, trước đó chưa có`
  },
}
