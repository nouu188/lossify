import type { AiTexts } from "@/texts/en/ai"

export const about: AiTexts["about"] = {
  title: "Cách Lossify AI hoạt động",
  intro:
    "Đây là phần mềm, không phải người. Lossify AI giúp chuẩn bị chương trình và không bao giờ tự quyết định.",

  does: {
    title: "Lossify AI làm được gì",
    list: [
      "Trả lời câu hỏi về chương trình của bạn: bài hát, tông, phân công, lịch tập và bài nên tập trước.",
      "Tìm giờ nhiều người rảnh, khi người phụ trách hỏi.",
      "Gợi ý thay đổi: thêm bài đề xuất, đổi thứ tự trong setlist, phân công, đổi tông hoặc xếp lịch tập. Bạn xem trước từng thay đổi, chọn “Áp dụng” thì mới lưu.",
    ],
  },
  doesNot: {
    title: "Những việc Lossify AI không làm",
    list: [
      "Tự thay đổi, xóa hay gửi bất cứ thứ gì.",
      "Xếp hạng, chấm điểm hay đánh giá thành viên, kể cả giọng hát và mức độ đáng tin của họ.",
      "Nghe bản thu, bắt chước giọng hát hoặc chép lời bài hát.",
      "Tư vấn về sức khỏe, pháp luật hay tiền bạc.",
    ],
  },
  how: {
    title: "Câu trả lời lấy từ đâu",
    text: "Lossify AI đọc tin nhắn của bạn, tìm thông tin trong những chương trình bạn được xem, rồi viết câu trả lời. Dưới mỗi câu trả lời có ghi Lossify AI đã xem những gì. AI vẫn có thể sai. Xem lại tên, tông và giờ trước khi làm theo.",
  },
  sent: {
    title: "Dữ liệu được gửi đi đâu",
    to: ({ model }) =>
      `Tin nhắn của bạn và những phần cần thiết của chương trình được gửi đến Anthropic, một công ty ở Mỹ${model ? `, để mô hình ${model} xử lý` : ""}. Tùy câu hỏi, những phần đó là:`,
    list: [
      "Chương trình và bài hát: tên chương trình, ngày, địa điểm, tên bài, nghệ sĩ, tông, tempo, thời lượng, thứ tự bài và số người thích một bài đề xuất.",
      "Lịch tập: ngày giờ, địa điểm, người tập và câu trả lời của từng người.",
      "Thành viên: được phân công gì, hát hoặc chơi được gì và tông nào hợp giọng họ.",
      "Mọi người thuộc bài đến đâu: số người theo từng bài, và câu trả lời của riêng bạn khi bạn hỏi về chính bạn.",
      "Giờ rảnh, khi người phụ trách hỏi: những giờ mọi người cùng rảnh, ai bận vào giờ đó và ai chưa điền giờ rảnh. Hỏi về một người thì giờ rảnh của người đó được gửi đi.",
    ],
    names:
      "Thành viên được ghi bằng mã, ví dụ P1, thay cho tên. Ai đã chọn ẩn khỏi Lossify AI thì được ghi là “một thành viên đã chọn ẩn”. Lossify chỉ thay những tên nhận ra được, không thay biệt danh hay tên người ngoài câu lạc bộ. Email, ảnh, thông tin đăng nhập, link và ghi chú trong Lossify không bao giờ được gửi.",
    kept: "Anthropic thường xóa dữ liệu này trong vòng 30 ngày, hoặc giữ lâu hơn nếu một tin nhắn bị đánh dấu vì nghi lạm dụng. Anthropic không dùng dữ liệu này để huấn luyện mô hình.",
  },
  kept: {
    title: "Lossify lưu gì",
    list: [
      "Đoạn chat của bạn: 30 ngày, hoặc đến khi bạn xóa.",
      "Nhật ký không có nội dung tin nhắn (lúc nào, mô hình nào, công cụ nào, có áp dụng hay không): 180 ngày. Trong 35 ngày đầu, nhật ký còn ghi tài khoản của bạn để tính hạn mức theo ngày và theo tháng, kể cả khi bạn đã xóa các đoạn chat.",
      "Câu trả lời bạn báo cáo: quản trị viên câu lạc bộ thấy lý do, và chỉ đọc được nội dung nếu bạn cho phép.",
    ],
  },
  choices: {
    title: "Lựa chọn của bạn",
    text: ({ club }) =>
      `Lossify AI chỉ hoạt động khi bạn bật, và bạn tắt lại lúc nào cũng được. Bạn có thể tải về hoặc xóa các đoạn chat, và ẩn thông tin của bạn khi người khác dùng AI. Không có AI thì mọi thứ trong Lossify vẫn dùng được. Muốn hỏi về dữ liệu của bạn thì hỏi quản trị viên ${club ? `của ${club}` : "câu lạc bộ"}.`,
    settings: "Mở cài đặt Lossify AI",
  },
}
