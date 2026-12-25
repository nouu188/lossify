import type { CoreTexts } from "@/texts/en/core"
import { say } from "@/texts/say"
import {
  ahead,
  atStart,
  count,
  countdown,
  countdownInside,
  dayInside,
  dayShort,
  first,
  of,
  who,
} from "@/texts/vi/words"

const NAMES = 3

export const needs: CoreTexts["needs"] = {
  running: {
    title: "Buổi tập đang diễn ra",
    soon: ({ time }) => `Buổi tập lúc ${time}`,
    why: ({ place, time, answers }) =>
      place
        ? `${place}, tập đến ${time}. ${answers}.`
        : `Tập đến ${time}. ${answers}.`,
    action: "Xem ai đến được",
  },
  lineup: {
    title: "Chưa có setlist",
    why: "Thêm bài vào setlist để mọi người bắt đầu tập.",
    whyWithIdeas: (ideas) =>
      `Đang có ${count(ideas, "bài đề xuất")}. Thêm vào setlist để mọi người bắt đầu tập.`,
    action: "Thêm bài",
    actionWithIdeas: "Chọn từ bài đề xuất",
  },
  crew: {
    nobody: "Chương trình này chưa có thành viên",
    onlyYou: "Chương trình này mới có mình bạn",
    onlyOne: "Chương trình này mới có 1 thành viên",
    why: "Thêm người vào chương trình rồi mới phân công được.",
    action: "Thêm người",
  },
  people: {
    title: ({ open, songs }) => {
      if (open < songs) return say`${of(open, songs, "bài")} chưa đủ người`
      return songs === 1
        ? "1 bài chưa đủ người"
        : `Cả ${count(songs, "bài")} đều chưa đủ người`
    },
    whyToday:
      "Còn vị trí chưa có người, hoặc bài chưa ghi cần những vị trí nào.",
    whySoon: "Chọn sớm để mọi người còn kịp tập.",
    whyLater: "Còn thời gian để hỏi xem ai muốn nhận.",
    action: "Chọn người",
  },
  rehearse: {
    title: (songs) => `${count(songs, "bài")} chưa có lịch tập`,
    noneAhead: "Sắp tới chưa có buổi tập nào",
    why: (_songs) => "Lossify tìm giờ nhiều người rảnh nhất.",
    action: "Xếp lịch tập",
  },
  incomplete: {
    title: (songs) => `${count(songs, "bài")} chưa có tông hoặc bản thu`,
    why: (_songs) => "Có đủ tông và bản thu thì mọi người mới tự tập được.",
    action: "Thêm tông và bản thu",
  },
  freeTime: {
    title: (people) => `${count(people, "người")} chưa điền giờ rảnh`,
    why: ({ people, days }) =>
      `Chưa biết ${who(people, NAMES)} rảnh lúc nào trong ${ahead(days)}.`,
    onlyYou: "Bạn chưa điền giờ rảnh",
    whyOnlyYou: ({ days }) =>
      `Lịch tập trong ${ahead(days)} dễ trùng lúc bạn bận.`,
    action: "Điền giờ rảnh",
  },
  answers: {
    title: ({ waiting, called, day }) =>
      `${waiting === called && called > 1 ? "Cả " : ""}${count(waiting, "người")} chưa trả lời buổi ${dayShort(day)}`,
    onlyYou: ({ day }) => `Bạn chưa trả lời buổi ${dayShort(day)}`,
    why: ({ days, time, people }) =>
      `${countdown(days)} tập lúc ${time}. Còn ${who(people, NAMES)} chưa trả lời.`,
    whyOnlyYou: ({ days, time }) => `${countdown(days)} tập lúc ${time}.`,
    action: "Trả lời",
  },
  settle: {
    title: ({ name }) => `Chốt giờ tập ${name}`,
    nobodyMissing: ({ day }) => `Không ai vắng ${dayInside(day)}.`,
    allAnswered: "Mọi người đã trả lời.",
    dayOver: ({ people }) =>
      `Đã quá hạn trả lời. Còn ${who(people, NAMES)} chưa trả lời.`,
    firstIsNear: ({ days }) => `Giờ đầu tiên là ${countdownInside(days)}.`,
    action: "Chốt giờ",
  },
  choosing: {
    title: ({ people, name }) =>
      `${count(people, "người")} chưa trả lời giờ tập ${name}`,
    why: ({ days, people }) =>
      `Hạn trả lời: ${countdownInside(days)}. Còn ${who(people, NAMES)} chưa trả lời.`,
    onlyYou: ({ name }) => `Bạn chưa trả lời giờ tập ${name}`,
    whyOnlyYou: ({ days }) => `Hạn trả lời: ${countdownInside(days)}.`,
    action: "Trả lời",
  },
  asked: {
    title: ({ names, day }) =>
      `${first(names, NAMES)} đề xuất giờ khác cho buổi ${dayShort(day)}`,
    why: "Chốt giờ đó, chọn lại cùng mọi người, hoặc giữ nguyên.",
    action: "Xem giờ đề xuất",
  },
  gear: {
    title: ({ things }) =>
      `${things.length === 1 ? things[0] : count(things.length, "món đồ")} chưa có người mang`,
    why: "Chọn sớm để còn kịp hỏi mượn.",
    action: "Chọn người mang",
  },
  gearAnswers: {
    title: (people) => `${count(people, "người")} chưa trả lời về đồ cần mang`,
    why: ({ people }) => `Chưa biết ${who(people, NAMES)} có mang được không.`,
    onlyYou: "Bạn chưa trả lời về đồ cần mang",
    whyOnlyYou: "Mọi người chưa biết bạn có mang được không.",
    action: "Trả lời",
  },
  gearDay: {
    title: ({ here, things }) => {
      if (here > 0) return say`Đã có ${of(here, things, "món đồ")}`
      const none = `${count(things, "món đồ")} ${things > 1 ? "đều " : ""}chưa đến nơi`
      return things > 1 ? `Cả ${none}` : none
    },
    why: ({ open }) =>
      open > 0
        ? `${count(open, "món đồ")} chưa có người mang.`
        : "Chọn món đồ đã đến nơi.",
    action: "Xem danh sách",
  },
  clash: {
    title: ({ day }) => `${dayShort(day)} có 2 buổi tập trùng giờ`,
    why: ({ people, show, other, fewer }) => {
      const names = atStart(who(people, NAMES))
      if (other === null) return `${names} phải tập cả 2 buổi ${show}.`
      const both = `${names} phải tập cả ${show} lẫn ${other}.`
      return fewer
        ? `${both} Dời buổi tập ${show} thì ít người phải đổi lịch hơn.`
        : both
    },
    action: "Dời buổi tập",
  },
  reported: {
    title: (answers) => `${count(answers, "câu trả lời")} của AI bị báo cáo`,
    why: "Báo cáo của thành viên trong 30 ngày qua. Xem câu trả lời sai ở đâu.",
    action: (_answers) => "Xem báo cáo",
  },
  noShow: {
    title: "Chưa có chương trình nào sắp tới",
    why: "Tạo chương trình rồi mới chọn bài và xếp lịch tập được.",
    action: "Tạo chương trình",
  },
  noParts: {
    title: (people) => `${count(people, "người")} chưa chọn giọng hát, nhạc cụ`,
    why: ({ people }) =>
      `Chưa biết ${who(people, NAMES)} có thể nhận vị trí nào.`,
    onlyYou: "Bạn chưa chọn giọng hát, nhạc cụ",
    whyOnlyYou: "Người phụ trách cần biết để phân công.",
    action: "Chọn giọng hát, nhạc cụ",
  },
  inNoShow: {
    title: (people) => `${count(people, "người")} chưa có chương trình nào`,
    why: ({ names }) =>
      `${first(names, NAMES)} đã vào câu lạc bộ nhưng chưa tham gia chương trình nào sắp tới.`,
    action: "Thêm vào chương trình",
  },
  requests: {
    title: (people) => `${count(people, "người")} đăng ký tham gia câu lạc bộ`,
    why: "Bạn duyệt thì họ mới vào được.",
    action: "Xem đăng ký",
  },
  hints: {
    voice: ({ name, songs }) => `${name} hát liền ${count(songs, "bài")}`,
    voiceWhy: ({ name, from, to }) =>
      `Từ bài ${from} đến bài ${to}. Xen một bài của người khác thì ${name} đỡ mệt giọng.`,
    sameKey: ({ songs }) => `${count(songs, "bài")} liền nhau cùng tông`,
    sameKeyWhy: ({ key, from, to }) =>
      `Bài ${from} đến bài ${to} đều bắt đầu ở tông ${key}. Xen một bài khác tông thì nghe đỡ đơn điệu.`,
  },
  invited: {
    title: (people) => `${count(people, "người")} được mời chưa tham gia`,
    why: "Lossify không gửi email. Nhắn người được mời đăng nhập bằng đúng email đã thêm rồi chọn “Tham gia”.",
    action: "Xem danh sách",
  },
}
