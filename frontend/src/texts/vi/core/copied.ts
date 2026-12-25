import type { CoreTexts } from "@/texts/en/core"
import type { Day } from "@/texts/day"
import type {
  CopiedGearTime,
  CopiedPlace,
  CopiedRehearsal,
} from "@/texts/en/core/copied"
import { lines } from "@/texts/say"
import {
  all,
  atStart,
  count,
  day,
  dayInside,
  either,
  span,
  when,
  whenInside,
} from "@/texts/vi/words"

const key = (key: string) => `tông ${key}`
/** "Trống bài “Quá Lâu” (tông G)" */
const place = ({ title, parts, key: tone }: CopiedPlace) =>
  `${all(parts)} bài “${title}”${tone ? ` (${key(tone)})` : ""}`
const forShows = (shows: string[]) =>
  shows.length > 2 ? "cho các chương trình sắp tới" : all(shows)
/** "tuần 4–10/1 " */
const ofWeek = (week?: { first: Day; last: Day }) =>
  week ? `tuần ${span(week.first, week.last)} ` : ""

/** "Hội trường A trước 18:00, thứ Ba 12/1" */
const gearBy = (venue: string, by: CopiedGearTime) =>
  `${venue ? `${venue} ` : ""}trước ${by.time}${by.day ? `, ${dayInside(by.day)}` : ""}`

/** What to play and who comes. */
const program = ({ called, note }: CopiedRehearsal) =>
  lines(
    note,
    called && `Thứ tự bài: ${called.songs.join(", ")}`,
    called
      ? called.names.length > 0 && `Người tập: ${called.names.join(", ")}`
      : "Tập cả chương trình"
  )
const youAll = ({ called }: CopiedRehearsal) => called?.given ?? "mọi người"

/** Written as one member writes to the others: the matter first, no "bạn", one "nhé" with the request. */
export const copied: CoreTexts["copied"] = {
  rehearsal: (r) =>
    lines(
      `Buổi tập: ${r.show}`,
      `${when(r.when)}, ${r.place}`,
      program(r),
      `${atStart(youAll(r))} đến được không? Trả lời ở đây nhé: ${r.link}`
    ),
  rehearsalMoved: (r) =>
    r.newTime
      ? lines(
          `Dời buổi tập: ${r.show}`,
          `Lịch mới: ${whenInside(r.when)}, ${r.place}`,
          r.newPlace
            ? `Lịch cũ: ${whenInside(r.before.when)}, ${r.before.place}`
            : `Lịch cũ: ${whenInside(r.before.when)}`,
          program(r),
          `Với lịch mới, ${youAll(r)} đến được không? Trả lời lại ở đây nhé: ${r.link}`
        )
      : lines(
          `Đổi địa điểm buổi tập: ${r.show}`,
          when(r.when),
          `Địa điểm mới: ${r.place}`,
          `Địa điểm cũ: ${r.before.place}`,
          program(r),
          `${atStart(youAll(r))} đến được không? Trả lời lại ở đây nhé: ${r.link}`
        ),
  rehearsalCancelled: (r) =>
    lines(
      `Hủy buổi tập: ${r.show}`,
      `${when(r.when)}, ${r.place}`,
      r.called &&
        r.called.names.length > 1 &&
        `Người tập: ${r.called.names.join(", ")}`,
      `Buổi này ${youAll(r)} nghỉ nhé.`
    ),

  answer: {
    one: (m) =>
      `${when(m.when)} có buổi tập ${m.show}. ${m.given} đến được không? Trả lời ở đây nhé: ${m.link}`,
    several: (m) =>
      `${when(m.when)} có buổi tập ${m.show}. Còn ${all(m.names)} chưa trả lời. Mọi người đến được hay không thì báo ở đây nhé: ${m.link}`,
    rehearsals: (m) =>
      lines(
        `Chưa trả lời lịch tập ${m.show}:`,
        ...m.rehearsals.map((r) => `${when(r.when)} còn ${all(r.names)}`),
        `Mọi người đến được buổi nào thì báo ở đây nhé: ${m.link}`
      ),
    all: (m) => {
      const please = m.freeTime
        ? `Trả lời và điền luôn giờ rảnh ở đây nhé: ${m.link}`
        : `Trả lời ở đây nhé: ${m.link}`
      return m.rehearsals.length === 1
        ? `${when(m.rehearsals[0])} có buổi tập ${m.show}. ${m.given} đến được không? ${please}`
        : lines(
            `Lịch tập ${m.show}:`,
            ...m.rehearsals.map(when),
            `${m.given} đến được buổi nào? ${please}`
          )
    },
  },

  freeTime: {
    one: (m) =>
      `${m.given} điền giờ rảnh ${ofWeek(m.week)}ở đây để xếp lịch tập ${forShows(m.shows)} nhé: ${m.link}`,
    several: (m) =>
      `Để xếp lịch tập ${forShows(m.shows)}, còn thiếu giờ rảnh ${ofWeek(m.week)}của ${all(m.names)}. Điền ở đây nhé: ${m.link}`,
    everyone: (m) =>
      `Mọi người điền giờ rảnh ${ofWeek(m.week) || "2 tuần tới "}ở đây để xếp lịch tập${m.shows ? ` ${forShows(m.shows)}` : ""} nhé: ${m.link}`,
  },

  parts: {
    one: (m) =>
      `${m.given} hát hoặc chơi nhạc cụ gì? Chọn ở đây để dễ phân công nhé: ${m.link}`,
    several: (m) =>
      `Còn ${all(m.names)} chưa chọn giọng hát, nhạc cụ. Chọn ở đây để dễ phân công nhé: ${m.link}`,
  },

  cast: {
    one: (m) =>
      m.places.length === 1
        ? `Trong ${m.show}, ${m.given} nhận ${place(m.places[0])} nhé. Xem bài và nghe bản thu ở đây: ${m.link}`
        : lines(
            `Trong ${m.show}, ${m.given} nhận:`,
            ...m.places.map(
              ({ title, parts, key: tone }) =>
                `${title}: ${all(parts)}${tone ? `, ${key(tone)}` : ""}`
            ),
            `Xem bài và nghe bản thu ở đây nhé: ${m.link}`
          ),
    several: (m) =>
      lines(
        `Phân công mới trong ${m.show}:`,
        ...m.people.map((p) => `${p.name}: ${p.places.map(place).join("; ")}`),
        `Xem bài và nghe bản thu ở đây nhé: ${m.link}`
      ),
  },

  welcome: {
    one: (m) =>
      `Chào ${m.given}. ${m.given} đã có tên trong ${m.show}, diễn ${dayInside(m.day)}. Vào đây chọn giọng hát, nhạc cụ và điền giờ rảnh nhé: ${m.link}`,
    several: (m) =>
      `Chào ${all(m.names)}. Mọi người đã có tên trong ${m.show}, diễn ${dayInside(m.day)}. Vào đây chọn giọng hát, nhạc cụ và điền giờ rảnh nhé: ${m.link}`,
  },

  invite: {
    one: (m) =>
      `Chào ${m.given}. Mời ${m.given} vào ${m.club} để tham gia ${m.show}. Vào bằng link này nhé: ${m.link}`,
    anyone: (m) =>
      `Vào ${m.club} bằng link này để tham gia ${m.show} nhé: ${m.link}`,
  },

  recruit: {
    text: (m) =>
      lines(
        `${m.club} tuyển thành viên mới.`,
        "Ai hát hoặc chơi nhạc cụ thì đăng ký tham gia nhé. Đăng nhập bằng Google, không cần bình luận."
      ),
    link: (m) => `Đăng ký ở đây: ${m.link}`,
  },
  result: (m) =>
    `Ai đã đăng ký tham gia ${m.club} thì mở lại link này bằng Chrome hoặc Safari để xem kết quả nhé: ${m.link}`,

  askForLink: {
    one: (m) =>
      m.newcomer
        ? `Nhờ ${m.given} gửi link mời vào câu lạc bộ cho ${m.newcomer} nhé. ${m.newcomer} sắp tham gia ${m.show}.`
        : `Nhờ ${m.given} gửi giúp link mời vào câu lạc bộ nhé. Sắp có người mới tham gia ${m.show}.`,
    several: (m) =>
      m.newcomer
        ? `Nhờ ${either(m.names)} gửi link mời vào câu lạc bộ cho ${m.newcomer} nhé. ${m.newcomer} sắp tham gia ${m.show}.`
        : `Nhờ ${either(m.names)} gửi giúp link mời vào câu lạc bộ nhé. Sắp có người mới tham gia ${m.show}.`,
  },

  pictures: (m) =>
    lines(
      `Ảnh mới: ${m.show}`,
      m.album &&
        [m.album, m.pictures && count(m.pictures, "ảnh")]
          .filter(Boolean)
          .join(", "),
      `Xem ở đây nhé: ${m.link}`
    ),

  gear: {
    list: (m) =>
      lines(
        `Đồ cần mang: ${m.show}`,
        !m.by
          ? [day(m.day), m.time, m.venue].filter(Boolean).join(", ")
          : m.by.day
            ? `Diễn ${dayInside(m.day)}. Mang đến ${gearBy(m.venue, m.by)}.`
            : `${day(m.day)}, mang đến ${gearBy(m.venue, m.by)}`,
        ...m.people.map((p) => `${p.name}: ${p.things.join(", ")}`),
        m.atVenue.length > 0 && `Có sẵn tại chỗ: ${m.atVenue.join(", ")}`,
        m.ask === "take"
          ? `Còn thiếu người mang ${all(m.open)}. Mang được món nào thì báo ở đây nhé: ${m.link}`
          : m.ask === "answer"
            ? `Mọi người xem đồ của mình và trả lời ở đây nhé: ${m.link}`
            : `Danh sách ở đây: ${m.link}`
      ),
    one: (m) =>
      `${day(m.day)} diễn ${m.show}${m.by ? `, đồ mang đến ${gearBy(m.venue, m.by)}` : ""}. ${m.given} mang ${all(m.things)} được không? Trả lời ở đây nhé: ${m.link}`,
    several: (m) =>
      `${day(m.day)} diễn ${m.show}. Còn ${all(m.names)} chưa trả lời về đồ cần mang. Mang được hay không thì báo ở đây nhé: ${m.link}`,
  },

  setlist: {
    heading: (s) =>
      [s.show, `${dayInside(s.day)}/${s.day.year}`, s.time, s.venue]
        .filter(Boolean)
        .join(", "),
    key,
  },
}
