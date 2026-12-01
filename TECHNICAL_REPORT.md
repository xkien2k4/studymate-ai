# TÀI LIỆU KỸ THUẬT — DỰ ÁN STUDYMATE AI
**Đề tài:** *Tìm hiểu và phân tích ứng dụng trí tuệ nhân tạo ChatGPT trong hỗ trợ học tập của sinh viên*

---

## 1. Phân tích yêu cầu & Kiến trúc hệ thống

### 1.1 Kiến trúc tổng thể (Client – Server – AI – Database)
Hệ thống được thiết kế theo mô hình 3 tầng tách biệt rõ ràng:
- **Tầng Trình diễn (Frontend - React + TypeScript + Tailwind CSS)**: Cung cấp giao diện đa chức năng (Dashboard, Trợ lý AI, Giải bài tập, Hỗ trợ lập trình, Tóm tắt tài liệu, Tạo câu hỏi ôn tập, Học ngoại ngữ, Lịch sử, Cài đặt) hỗ trợ Responsive và Light/Dark Mode.
- **Tầng Nghiệp vụ & Bảo mật (Backend - Express.js + TypeScript)**: Tiếp nhận yêu cầu HTTP qua `/api/*`, xác thực người dùng bằng JWT Bearer Token, mã hóa mật khẩu bằng `bcryptjs`, trích xuất nội dung tệp PDF/DOCX/TXT, quản lý System Prompt sư phạm và giao tiếp bảo mật với API AI (OpenAI / Gemini).
- **Tầng Lưu trữ (Database - SQLite `better-sqlite3`)**: Lưu trữ bền vững toàn bộ tài khoản, lịch sử hội thoại, tài liệu, đề trắc nghiệm, kết quả chấm điểm và thông báo theo khóa ngoại `user_id`.

### 1.2 Cấu trúc thư mục dự án

```text
├── server.ts                       # Điểm khởi chạy Express + Vite middleware / static dist
├── server/
│   ├── db.ts                       # Kết nối SQLite, khởi tạo 10 bảng & chỉ mục
│   ├── auth.ts                     # Tạo/xác thực JWT, hash bcrypt, middleware requireAuth
│   ├── ai.ts                       # Tích hợp OpenAI & Gemini API + Timeout + Retry
│   ├── seed.ts                     # Dữ liệu sinh viên mẫu phục vụ kiểm thử ban đầu
│   └── routes/
│       ├── authRoutes.ts           # Đăng ký, đăng nhập, quên/đổi mật khẩu, hồ sơ, avatar
│       └── studyRoutes.ts          # Dashboard, Chat, Homework, Coding, Docs, Quiz, History
├── src/
│   ├── App.tsx                     # Khung ứng dụng, Sidebar, Header, điều hướng & theme
│   ├── types.ts                    # Định nghĩa kiểu dữ liệu TypeScript dùng chung
│   ├── lib/api.ts                  # HTTP Client giữ JWT trong bộ nhớ, chuẩn hóa lỗi
│   └── components/
│       ├── AuthScreen.tsx          # Giao diện Đăng nhập / Đăng ký / Khôi phục mật khẩu
│       ├── DashboardView.tsx       # Bảng điều khiển thống kê thực & hỏi nhanh
│       ├── ChatWorkspace.tsx       # Không gian Chat, Giải bài tập, Lập trình, Ngoại ngữ
│       ├── DocumentSummarizerView.tsx # Tải lên & tóm tắt tài liệu PDF/DOCX/TXT
│       ├── QuizCenterView.tsx      # Sinh đề ôn tập, làm bài & chấm điểm tự động
│       ├── HistoryView.tsx         # Tìm kiếm, lọc & mở lại lịch sử học tập
│       ├── SettingsView.tsx        # Hồ sơ, ảnh đại diện, đổi mật khẩu & sơ đồ 7 bước
│       ├── MarkdownRenderer.tsx    # Hiển thị Markdown & code block kèm nút sao chép
│       └── AvatarBadge.tsx         # Hiển thị ảnh đại diện và fallback ký tự đầu
├── README.md
└── TECHNICAL_REPORT.md
```

---

## 2. Thiết kế cơ sở dữ liệu quan hệ (SQLite)

Hệ thống sử dụng 10 bảng với ràng buộc `FOREIGN KEY ... ON DELETE CASCADE`:

1. **`users`**: `id` (PK), `full_name`, `email` (UNIQUE), `password_hash`, `student_id`, `major`, `university`, `avatar_url`, `preferred_language`, `theme_preference`, `created_at`, `updated_at`.
2. **`conversations`**: `id` (PK), `user_id` (FK -> `users.id`), `title`, `mode` (`chat|homework|coding|language|study_plan`), `metadata_json`, `created_at`, `updated_at`.
3. **`messages`**: `id` (PK), `conversation_id` (FK -> `conversations.id`), `role` (`user|assistant`), `content`, `provider`, `model`, `is_demo`, `error_message`, `created_at`.
4. **`documents`**: `id` (PK), `user_id` (FK -> `users.id`), `file_name`, `file_type`, `file_size`, `extracted_text`, `summary_markdown`, `key_concepts_json`, `revision_notes`, `provider`, `is_demo`, `created_at`.
5. **`quizzes`**: `id` (PK), `user_id` (FK -> `users.id`), `topic`, `difficulty`, `question_type`, `question_count`, `provider`, `is_demo`, `created_at`.
6. **`quiz_questions`**: `id` (PK), `quiz_id` (FK -> `quizzes.id`), `question_index`, `question_text`, `options_json`, `correct_option`, `sample_answer`, `explanation`.
7. **`quiz_results`**: `id` (PK), `quiz_id` (FK -> `quizzes.id`), `user_id` (FK -> `users.id`), `answers_json`, `score`, `correct_count`, `total_questions`, `completed_at`.
8. **`study_history`**: `id` (PK), `user_id` (FK -> `users.id`), `module_type`, `title`, `summary`, `reference_id`, `created_at`.
9. **`notifications`**: `id` (PK), `user_id` (FK -> `users.id`), `title`, `message`, `is_read`, `created_at`.
10. **`password_resets`**: `id` (PK), `user_id` (FK -> `users.id`), `reset_code`, `expires_at`, `used`, `created_at`.

---

## 3. Nguyên lý hoạt động & Luồng xử lý 7 bước của hệ thống AI

```text
[Bước 1] Sinh viên nhập câu hỏi / đề bài / mã nguồn / tải tài liệu
    │
    ▼
[Bước 2] Frontend gửi yêu cầu (JSON hoặc Multipart FormData) kèm JWT qua /api/*
    │
    ▼
[Bước 3] Backend xác thực JWT, kiểm tra đầu vào hợp lệ & định tuyến chế độ
    │
    ▼
[Bước 4] Backend truy vấn ngữ cảnh (12 tin nhắn gần nhất) & gắn System Prompt sư phạm
    │
    ▼
[Bước 5] Mô hình AI (OpenAI ChatGPT / Google Gemini) phân tích và sinh câu trả lời
    │
    ▼
[Bước 6] Backend lưu câu hỏi, phản hồi & ghi nhận lịch sử vào SQLite theo user_id
    │
    ▼
[Bước 7] Frontend render Markdown / Code Block / Bảng câu hỏi trắc nghiệm & thông báo
```

### Kỹ thuật Prompt Engineering áp dụng cho trợ giảng đại học
- **Vai trò cố định**: Thiết lập nguyên tắc sư phạm không khuyến khích học thuộc mà giải thích từ gốc rễ, chia nhỏ bước và nêu ví dụ minh họa.
- **Giảm ảo giác (Hallucination Mitigation)**: Yêu cầu mô hình thông báo rõ khi thiếu dữ kiện đề bài hoặc chưa chắc chắn thay vì tự tạo thông tin.
- **Đầu ra có cấu trúc (Structured Outputs)**: Sử dụng JSON Schema cho tác vụ Tóm tắt tài liệu và Sinh đề trắc nghiệm để đảm bảo đúng 4 phương án A, B, C, D và đúng 1 đáp án chính xác.

---

## 4. Kịch bản kiểm thử chức năng & Bảo mật (10 tình huống)

| STT | Kịch bản kiểm thử | Kết quả kỳ vọng |
| --- | --- | --- |
| 1 | Đăng ký tài khoản mới và đăng nhập | Tạo user mới với bcrypt hash, cấp JWT hợp lệ, Dashboard hiển thị 0 dữ liệu riêng. |
| 2 | Đặt câu hỏi kiến thức cho Trợ lý AI | AI trả lời từng bước dễ hiểu, lưu vào `conversations` & `messages` kèm thời gian. |
| 3 | Yêu cầu giải thích khái niệm CNTT | Trả lời theo cấu trúc bản chất, bảng so sánh và ví dụ minh họa. |
| 4 | Yêu cầu viết chương trình Python | Sinh code trong code block chuẩn `python`, hỗ trợ sao chép 1 chạm và phân tích Big-O. |
| 5 | Yêu cầu sửa lỗi một đoạn mã nguồn | Chỉ ra nguyên nhân gây lỗi, cách khắc phục và mã đã sửa hoàn chỉnh. |
| 6 | Tải tài liệu PDF/DOCX/TXT và tóm tắt | Backend đọc trích xuất văn bản thực tế, trả về tóm tắt, khái niệm và ghi chú ôn tập. |
| 7 | Tạo 10 câu hỏi trắc nghiệm & nộp bài | Sinh đủ 10 câu A/B/C/D, cho phép chọn đáp án, chấm điểm thang 10 và xem giải thích. |
| 8 | Kiểm tra lưu lịch sử & tiếp tục hội thoại | Lịch sử tìm kiếm/lọc hoạt động chính xác, bấm "Mở lại" tiếp tục mạch hội thoại cũ. |
| 9 | Kiểm tra xử lý khi API AI lỗi / chưa có key | Hiển thị thông báo lỗi rõ ràng theo mã HTTP (401/429/503/504) và cho phép bấm *Gửi lại yêu cầu*. |
| 10 | Kiểm tra bảo vệ dữ liệu giữa 2 tài khoản | Tài khoản B không thể xem, sửa hoặc xóa hội thoại/tài liệu/quiz của tài khoản A (HTTP 404). |
