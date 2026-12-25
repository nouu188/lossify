import type { ShowTexts } from "@/texts/en/show"
import {
  all,
  count,
  minutes,
  spokenOf,
  when,
  whenInside,
} from "@/texts/vi/words"

export const polls: ShowTexts["polls"] = {
  planned: "Đã có lịch",
  toPlanned: "Xem buổi đã có lịch",
  passed: "Các giờ này đã qua.",
  isGone: "Buổi tập này không còn nữa.",
  edit: ({ name }) => `Sửa buổi tập ${name}`,
  more: ({ name }) => `Thao tác khác cho buổi tập ${name}`,

  freeOfSilent: (people) =>
    `Trong số chưa trả lời, ${count(people, "người")} rảnh giờ này.`,
  free: (others) =>
    others === 0
      ? "Chưa ai khác điền rảnh giờ này."
      : `${count(others, "người")} khác rảnh giờ này.`,

  answered: ({ people, needed }) =>
    `${spokenOf(people, needed, "người")} đã trả lời`,
  haveAnswered: "Đã trả lời",
  person: {
    allTimes: "Giờ nào cũng đến được",
    late: ({ times }) => `Đến muộn ${all(times)}`,
    no: ({ times }) => `Không đến được ${all(times)}`,
    none: ({ times }) => `Chưa trả lời ${all(times)}`,
    free: ({ times }) => `Rảnh ${all(times)}`,
  },
  sheet: {
    title: ({ name }) => `${name} đến được giờ nào?`,
    ownWord: ({ name }) =>
      `Giờ nào ${name} tự trả lời thì chỉ ${name} đổi được.`,
    free: "Rảnh",
    next: "Người tiếp theo",
  },

  again: {
    open: "Đang chọn lại giờ. Chưa chốt giờ mới thì vẫn tập giờ cũ.",
    choose: "Chọn lại giờ",
    keep: "Giữ nguyên giờ",
    keepQuestion: ({ when }) => `Giữ nguyên ${whenInside(when)}?`,
    keepText: (people) =>
      `${count(people, "người")} đã trả lời các giờ khác. Những câu trả lời đó sẽ bị xóa.`,
    chooseOn: "Chọn tiếp",
    kept: "Buổi tập giữ nguyên giờ",
    notKept: "Chưa lưu được.",
    asked: ({ names }) => `${all(names)} đề xuất giờ khác.`,
  },

  cancelQuestion: ({ name }) => `Hủy buổi tập ${name}?`,
  cancelled: ({ name }) => `Đã hủy buổi tập ${name}`,

  planner: {
    how: "Cách chốt giờ",
    now: "Chốt giờ ngay",
    together: "Cùng chọn giờ",
    addTime: "Thêm giờ này",
    chosen: (times) => `${count(times, "khung giờ")} đã chọn`,
    remove: ({ when }) => `Bỏ ${whenInside(when)}`,
    removeQuestion: "Bỏ khung giờ này?",
    removeText: ({ when: w, others }) =>
      `${when(w)}. ${count(others, "người")} khác đã trả lời giờ này.`,
    removeAction: "Bỏ khung giờ",
    answers: (people) => `${count(people, "người")} đã trả lời`,
    place: "Địa điểm (nếu đã biết)",
    start: "Bắt đầu chọn giờ",
    longer: ({ people, minutes: n }) =>
      `${count(people, "người")} đã trả lời cho buổi tập ${minutes(n)}. Tập lâu hơn thì ${people === 1 ? "người đó" : "họ"} phải trả lời lại.`,
    started: "Đã bắt đầu chọn giờ",
    startedText: "Nhắn vào nhóm chat để ai cũng biết.",
    notStarted: "Chưa bắt đầu chọn giờ được.",
    isSet: "Giờ tập đã được chốt",
  },
}
