import type { CoreTexts } from "@/texts/en/core"
import type { PollName } from "@/texts/en/core/shared"
import type { When } from "@/texts/day"
import { unbroken } from "@/texts/say"
import {
  atStart,
  count,
  dayInside,
  dayShort,
  minutes,
  send,
  whenInside,
  who,
} from "@/texts/vi/words"

/** Short, because it stands in rows. */
const when = (w: When) => `${dayShort(w.day)}, ${w.time}`

const bySongs = ({ song, songs }: PollName) =>
  songs > 1 ? `“${song}” và ${count(songs - 1, "bài")} khác` : `“${song}”`

const counts: CoreTexts["shared"]["answers"]["counts"] = ({
  yes,
  late,
  no,
  none,
  isOver = false,
}) => {
  const called = yes + late + no + none
  const silent = isOver ? "không trả lời" : "chưa trả lời"
  if (called === 0) return isOver ? "Không có người tập" : "Chưa có người tập"
  if (called === 1) {
    if (yes) return "Đến được"
    if (late) return "Đến muộn"
    return no ? "Không đến được" : atStart(silent)
  }
  if (none === called)
    return `${count(called, "người")}, ${isOver ? "không" : "chưa"} ai trả lời`
  if (yes === called) return `Cả ${count(called, "người")} đều đến được`
  return (
    [
      [yes, "đến được"] as const,
      [late, "đến muộn"] as const,
      [no, "không đến được"] as const,
      [none, silent] as const,
    ]
      .filter(([n]) => n > 0)
      // Lines break only behind a comma: "1 không đến" says something else.
      .map(([n, said]) => unbroken(count(n, said)))
      .join(", ")
  )
}

export const shared: CoreTexts["shared"] = {
  send: {
    reminder: send("lời nhắc"),
    reminderFor: ({ rehearsals, all }) =>
      send(`lời nhắc cho ${all ? "cả " : ""}${count(rehearsals, "buổi")}`),
    message: send("tin nhắn"),
    messageFor: ({ name }) => send(`tin nhắn cho ${name}`),
    messageForAll: (people) =>
      send(`tin nhắn chung cho cả ${count(people, "người")}`),
    songs: send("phân công"),
    welcome: send("lời chào"),
    invite: send("lời mời"),
    request: send("lời nhờ gửi link"),
    planned: send("tin báo lịch tập"),
    newTime: send("tin báo lịch mới"),
    newPlace: send("tin báo địa điểm mới"),
    cancellation: send("tin báo hủy"),
    times: send("tin chọn giờ"),
    setTime: send("tin báo giờ tập"),
    keptTime: send("tin giữ nguyên giờ"),
    pictures: send("tin báo ảnh mới"),
    gear: send("danh sách"),
    sorting: send("lời nhờ lọc ảnh"),
    sorted: send("tin đã lọc xong"),
    editor: send("tin cho người chỉnh ảnh"),
  },
  copy: "Sao chép",
  copied: "Đã sao chép",
  copiedToSend: "Đã sao chép. Dán vào tin nhắn để gửi.",
  cannotCopy: "Không sao chép được. Chọn nội dung rồi tự sao chép.",

  answers: {
    yes: "Đến được",
    late: "Đến muộn",
    no: "Không đến được",
    none: "Chưa trả lời",
    silent: "Không trả lời",
    told: ({ time, by }) =>
      time
        ? `Đến lúc ${time}, ${by ?? "bạn"} ghi giúp`
        : `${atStart(by ?? "bạn")} ghi giúp`,
    counts,
  },
  reply: {
    question: "Bạn đến được không?",
    said: {
      yes: "Bạn sẽ đến",
      late: "Bạn sẽ đến muộn",
      no: "Bạn không đến được",
    },
    writtenBy: {
      yes: ({ name }) =>
        `${name ?? "Một thành viên cũ"} ghi giúp bạn: Đến được`,
      late: ({ name }) =>
        `${name ?? "Một thành viên cũ"} ghi giúp bạn: Đến muộn`,
      no: ({ name }) =>
        `${name ?? "Một thành viên cũ"} ghi giúp bạn: Không đến được`,
    },
    addNote: "Thêm ghi chú",
    editNote: "Sửa ghi chú",
    note: "Ghi chú của bạn",
    whoReads:
      "Người phụ trách và quản trị viên câu lạc bộ đọc được ghi chú này.",
    noteWhenLate: "Mấy giờ bạn đến?",
    noteOptional: "Ghi chú (nếu cần)",
    send: "Gửi",
    failed: "Chưa lưu được câu trả lời.",
    saved: "Đã lưu câu trả lời",
    savedMore: "Bạn có thể đổi lại trong Lịch tập của chương trình.",
  },
  gear: {
    question: ({ thing }) => `Bạn mang ${thing} được không?`,
    answers: { yes: "Mang được", no: "Không mang được" },
    said: { yes: "Bạn sẽ mang", no: "Bạn không mang được" },
    writtenBy: {
      yes: ({ name }) =>
        `${name ?? "Một thành viên cũ"} ghi giúp bạn: Mang được`,
      no: ({ name }) =>
        `${name ?? "Một thành viên cũ"} ghi giúp bạn: Không mang được`,
    },
  },
  rehearsal: {
    now: "Đang diễn ra",
    startsIn: (minutes) => `${count(minutes, "phút")} nữa bắt đầu`,
    moved: ({ when: w }) => `Đã dời. Lịch cũ: ${when(w)}.`,
    movedAway: ({ when: w, place }) => `Đã dời. Lịch cũ: ${when(w)}, ${place}.`,
    newPlace: ({ place }) => `Đã đổi địa điểm. Địa điểm cũ: ${place}.`,
    timeSet: "Đã chốt giờ.",
  },
  poll: {
    title: "Đang chọn giờ",
    name: (r) => {
      if (r.fullCast) return "Tập cả chương trình"
      return r.song === null ? "Buổi tập" : bySongs(r)
    },
    nameInside: (r) => {
      if (r.fullCast) return "cả chương trình"
      return r.song === null ? "buổi này" : bySongs(r)
    },
    about: ({ minutes: n, place }) =>
      `${minutes(n)}${place ? `, ${place}.` : ". Chưa có địa điểm."}`,
    answerBy: ({ day }) => `Hạn trả lời: ${day ? dayInside(day) : "hôm nay"}`,
    question: "Giờ nào bạn đến được?",
    longer: ({ before, now }) =>
      `Buổi tập dài thêm, từ ${minutes(before)} lên ${minutes(now)}, nên cần trả lời lại.`,
    whoSees: "Người tập cùng xem được câu trả lời của bạn.",
    answers: { yes: "Đến được", late: "Đến muộn", no: "Không đến được" },
    said: {
      yes: "Bạn đến được.",
      late: "Bạn đến muộn.",
      no: "Bạn không đến được.",
    },
    addedBy: ({ name }) => `${name ?? "Một thành viên cũ"} ghi giúp bạn.`,
    whoCan: ({ yes, late, no }) =>
      [
        (yes.you || yes.names.length > 0) && `${atStart(who(yes, 3))} đến được`,
        late > 0 && unbroken(count(late, "đến muộn")),
        no > 0 && unbroken(count(no, "không đến được")),
      ]
        .filter(Boolean)
        .join(", "),
    everyone: "Mọi người đều đến được",
    nobodyMissing: "Không ai vắng",
    noAnswers: "Chưa ai trả lời",
    counts: ({ yes, late, no, none }) => counts({ yes, late, no, none }),
    suggestedBy: ({ name }) => `${name ?? "Bạn"} đề xuất.`,

    useFreeTime: "Dùng giờ rảnh đã điền",
    usedFreeTime: (times) => `Đã trả lời ${count(times, "khung giờ")}`,
    restNo: (times) =>
      `${times === 1 ? "Giờ" : "Các giờ"} còn lại: Không đến được`,
    allAnswered: "Đã trả lời hết",
    change: "Đổi câu trả lời",

    suggest: "Đề xuất giờ khác",
    takeBack: "Bỏ giờ này",
    notTakenBack: "Chưa bỏ được giờ này.",
    form: {
      free: "Giờ bạn rảnh",
      other: "Giờ khác",
      date: "Ngày",
      start: "Bắt đầu",
      length: ({ minutes: n, isSet }) =>
        `Tập ${minutes(n)} như ${isSet ? "giờ đang có" : "các giờ khác"}.`,
      send: "Đề xuất giờ này",
      failed: "Chưa lưu được giờ này.",
      added: "Đã thêm giờ của bạn",
      forAdmins: "Đã lưu giờ bạn đề xuất. Người phụ trách sẽ thấy ở Trang chủ.",
    },
    mine: ({ when: w }) => `Bạn đã đề xuất ${whenInside(w)}.`,
    mineKept: ({ when: w }) =>
      `Bạn đã đề xuất ${whenInside(w)}. Giờ tập giữ nguyên.`,

    present: ({ when: w }) =>
      `Giờ đang có: ${whenInside(w)}. Chưa chốt giờ mới thì vẫn tập giờ cũ.`,
    presentShort: "Đang chọn lại giờ.",

    set: "Chốt giờ này",
    notSet: "Chưa chốt được giờ.",
    hasChanged: "Buổi tập vừa có thay đổi. Bạn xem lại rồi chốt giờ.",
    place: {
      question: "Tập ở đâu?",
      place: "Địa điểm",
      recent: "Địa điểm dùng gần đây",
      action: "Chốt giờ",
    },
    isSet: ({ when: w, place }) =>
      `Đã chốt: ${whenInside(w)}${place && `, ${place}`}`,
    changedSince: "Không hoàn tác được vì buổi tập đã thay đổi.",
    oldTimeTaken: "Không hoàn tác được vì giờ cũ đã có buổi tập khác.",
    unset: "Buổi tập quay lại phần chọn giờ",
  },

  readiness: {
    question: ({ song }) => `Bạn thuộc bài “${song}” chưa?`,
    learning: "Đang tập",
    nearly: "Gần thuộc",
    ready: "Đã thuộc",
    none: "Chưa trả lời",
  },
  freeTime: {
    "other-times": "Rảnh giờ khác",
    "not-that-week": "Chưa điền tuần đó",
    nothing: "Chưa điền giờ rảnh",
  },
  messages: "Thông báo",
  closeMessage: "Đóng thông báo",
  noParts: "Câu lạc bộ chưa có danh sách giọng hát và nhạc cụ.",

  someoneWhoLeft: "Thành viên cũ",
  removedSong: "Bài đã xóa",
  formerMember: "một thành viên cũ",

  cover: {
    colour: "Màu",
    drawing: "Hình vẽ",
    random: "Chọn ngẫu nhiên",
    inks: {
      lacquer: "Đỏ sơn mài",
      turmeric: "Vàng nghệ",
      jade: "Xanh ngọc",
      indigo: "Xanh chàm",
      rose: "Hồng",
      leaf: "Xanh lá",
      plum: "Tím mận",
      slate: "Xanh đêm",
    },
    motifs: {
      moon: "Trăng trên mặt nước",
      waves: "Sóng biển",
      rays: "Micro",
      rain: "Chiếc ô dưới mưa",
      record: "Đĩa than",
      strings: "Dây đàn guitar",
      birds: "Chim đậu dây điện",
      hills: "Đồi núi",
      lotus: "Hoa sen",
      window: "Cửa sổ",
      boat: "Con thuyền",
      lamp: "Đèn đường",
    },
  },
  recordingOn: ({ song, provider }) => `${song} trên ${provider}`,
  theme: {
    label: "Giao diện",
    light: "Sáng",
    dark: "Tối",
    system: "Theo thiết bị",
  },
  chart: {
    asTable: "Xem dạng bảng",
    asChart: "Xem dạng biểu đồ",
    fewer: "Thu gọn",
    withNumbers: ({ name, parts }) => {
      const some = parts.filter(({ value }) => value > 0)
      return some.length === 0
        ? name
        : `${name}: ${some.map(({ value, label }) => `${value} ${label}`).join(", ")}`
    },
  },
  timeZone: {
    cities: { hcm: "TP. Hồ Chí Minh" },
    detail: ({ offset }) => offset,
  },

  state: {
    forbidden: "Bạn không xem được trang này",
    forbiddenWhy: "Bạn chưa có quyền xem nội dung này.",
    clubAdminsOnly: "Chỉ quản trị viên câu lạc bộ xem được mục này",
    clubAdminsOnlyWhy:
      "Bạn phụ trách chương trình nên xem được các tab còn lại.",
    openOverview: "Mở Tổng quan",
    gone: "Không mở được chương trình này",
    goneWhy:
      "Chương trình có thể đã bị xóa, hoặc bạn không còn trong chương trình.",
    backToShows: "Về Chương trình",
    unavailable: "Chưa kết nối được với Lossify",
    unavailableWhy: "Kiểm tra mạng rồi thử lại sau ít phút.",
    serverFault:
      "Máy chủ Lossify đang bị lỗi, không phải do mạng của bạn. Thử lại sau ít phút. Nếu vẫn bị lỗi, báo cho người quản lý máy chủ.",
    notFound: "Không có trang này",
    notFoundWhy: "Xem lại đường link, hoặc về Trang chủ.",
    notLoaded: ({ what }) =>
      `Chưa tải được ${what}. Kiểm tra mạng rồi thử lại.`,
    offline: "Không có mạng. Bạn vẫn xem được, nhưng chưa lưu được thay đổi.",
    backOnline: "Đã có mạng lại.",
    starting:
      "Lossify đang khởi động sau một lúc không có người dùng, thường mất khoảng một phút. Trang sẽ tự mở.",
    startingHere:
      "Lossify đang khởi động sau một lúc không có người dùng, thường mất khoảng một phút. Bạn vẫn xem được, thay đổi sẽ được lưu ngay sau đó.",
    startingLong: "Lossify vẫn chưa khởi động xong. Trang sẽ tiếp tục thử lại.",
    changeWaits:
      "Lossify đang khởi động. Thay đổi sẽ được lưu sau khoảng một phút.",
    signOutFailed: "Chưa đăng xuất được. Kiểm tra mạng rồi thử lại.",
  },
  conflict: {
    // The time first: "sửa giờ 3 giờ trước" would read like three o'clock.
    text: ({ who = "có người", what = "nội dung này", ago }) =>
      `${ago ? `${atStart(ago)}, ${who} sửa ${what}` : `${atStart(who)} vừa sửa ${what}`}. Những gì bạn nhập vẫn còn.`,
    useTheirs: ({ name }) => `Dùng bản của ${name}`,
    useOther: "Dùng bản của người đó",
    keepMine: "Lưu bản vừa nhập",
  },
}
