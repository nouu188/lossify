import type { CoreTexts } from "@/texts/en/core"

export const fields: CoreTexts["fields"] = {
  chooseDate: "Chọn ngày",
  wrongDate:
    "Không nhận ra ngày này. Nhập ngày rồi đến tháng, ví\u00a0dụ\u00a026/12.",
  noSuchDay: ({ day, month, year }) =>
    `Tháng ${month}${day === 29 ? `/${year}` : ""} không có ngày ${day}.`,
  previousMonth: "Tháng trước",
  nextMonth: "Tháng sau",
  previousYear: "Năm trước",
  nextYear: "Năm sau",
  chooseMonth: "chọn tháng",
  today: "Hôm nay",
  times: "Chọn giờ",
}
