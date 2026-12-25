import type { ClubTexts } from "@/texts/en/club"
import { say } from "@/texts/say"
import { count, countdownInside, of, readAs } from "@/texts/vi/words"

export const overview: ClubTexts["overview"] = {
  what: "trang Tổng quan",
  nothingAhead:
    "Khi bạn phụ trách một chương trình sắp tới, việc cần làm sẽ hiện ở đây.",

  show: ({ show, days }) => `${show}, ${countdownInside(days)} diễn`,
  today: {
    above: ({ time }) => `Hôm nay, ${time}`,
    text: "Chưa ghi địa điểm.",
  },
  calm: {
    title: "Không còn việc gì cần làm",
    text: "Bài nào cũng đủ người, có tông, bản thu và lịch tập.",
    titleWaiting: "Không có việc gì gấp",
    textWaiting: "Việc còn lại làm sau vẫn kịp.",
  },

  open: {
    due: "Việc cần làm",
    waiting: "Chưa gấp",
    show: ({ show, days }) => `${show}, ${countdownInside(days)} diễn.`,
    more: (n) => `Xem thêm ${count(n, "việc")}`,
    moreByShow: (n) => `Xem thêm ${count(n, "việc")}`,
    moreWaiting: (n) => `Xem ${count(n, "việc")} chưa gấp`,
    club: "Câu lạc bộ",
  },

  shows: {
    title: "Sắp diễn",
    yours: (_n) => "Chương trình bạn phụ trách",
    all: (n) => `Xem cả ${count(n, "chương trình")}`,
    daysLeft: ({ days, big, small }) =>
      say`${big(String(days))} ${small("ngày nữa")}`,
    today: "Hôm nay",

    songs: "Bài hát",
    songsFact: ({ songs, needPeople }) => {
      if (songs === 0) return "Chưa có bài nào"
      const complete = songs - needPeople
      if (songs === 1)
        return complete === 1 ? "1 bài, đủ người" : "1 bài, chưa đủ người"
      if (complete === songs) return `Cả ${count(songs, "bài")} đều đủ người`
      if (complete === 0) return `Cả ${count(songs, "bài")} đều chưa đủ người`
      return say`${of(complete, songs, "bài")} đủ người`
    },
    practice: "Thuộc bài",
    practiceFact: ({ songs, ready }) => {
      if (songs === 0) return "Chưa có bài nào"
      // A song counts once everybody on it says so. One person may well know theirs.
      if (ready === 0) return "Chưa có bài nào mà ai cũng thuộc"
      if (ready < songs)
        return say`${of(ready, songs, "bài")} mọi người đều thuộc`
      return `${songs === 1 ? "1 bài" : `Cả ${count(songs, "bài")}`}, mọi người đều thuộc`
    },
    silent: (people) => `${count(people, "người")} chưa trả lời`,
    rehearsal: "Buổi tập",
    noRehearsal: "Chưa có lịch tập",
  },

  steps: {
    title: "Những bước đầu tiên",
    above: ({ step, all }) =>
      readAs(`Bước ${step}/${all}`, `Bước ${step} trong ${all} bước`),
    here: "Bạn đang ở bước này.",
    ticked: "Đã xong",
    invite: {
      title: "Mời thành viên",
      open: "Gửi link mời vào nhóm chat. Ai mở link và đăng nhập là vào được câu lạc bộ.",
      joined: (people) => `Đã có ${count(people, "thành viên")}.`,
      invited: (people) =>
        `${count(people, "người")} được mời bằng email. Nhắn ${people === 1 ? "người đó" : "họ"} đăng nhập rồi chọn “Tham gia”.`,
    },
    show: {
      title: "Tạo chương trình",
      open: "Lúc đầu chỉ cần tên và ngày diễn.",
      done: ({ name }) => `Đã có ${name}.`,
    },
    songs: {
      title: "Thêm bài vào setlist",
      open: "Có setlist thì ai cũng biết mình có bài nào, tông gì.",
      later: "Tạo chương trình trước, rồi mới thêm bài được.",
    },
  },
}
