import type { AiTexts } from "@/texts/en/ai"

export const consent: AiTexts["consent"] = {
  title: "Bật Lossify AI?",
  body: (club) => [
    "Khi bạn hỏi, Lossify gửi tin nhắn đó và những phần cần thiết của chương trình, như tên bài, tông và giờ tập, đến Anthropic, công ty Mỹ vận hành mô hình AI. Nếu nhận ra tên thành viên, Lossify thay tên đó bằng một mã. Email, ảnh và thông tin đăng nhập không bao giờ được gửi đi.",
    "Anthropic thường xóa dữ liệu này trong vòng 30 ngày, hoặc giữ lâu hơn nếu một tin nhắn bị đánh dấu vì nghi lạm dụng, và không dùng dữ liệu này để huấn luyện mô hình. Đoạn chat của bạn được lưu trong Lossify 30 ngày.",
    `${club} chịu trách nhiệm về dữ liệu của bạn. Muốn hỏi về dữ liệu thì hỏi quản trị viên câu lạc bộ. Bạn có thể tắt Lossify AI, tải về hoặc xóa các đoạn chat bất cứ lúc nào.`,
  ],
  adult: "Tôi đã đủ 18 tuổi",
  agree: "Bật AI",
  decline: "Để sau",
  more: "Cách hoạt động",
  failed: "Chưa bật được Lossify AI. Thử lại.",
}
