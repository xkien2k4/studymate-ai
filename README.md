# StudyMate AI — Trợ lý học tập thông minh dành cho sinh viên

Sản phẩm thực nghiệm phục vụ đề tài báo cáo môn **Nhập môn Trí tuệ nhân tạo**:  
*"Tìm hiểu và phân tích ứng dụng trí tuệ nhân tạo ChatGPT trong hỗ trợ học tập của sinh viên"*.

StudyMate AI hoạt động hoàn toàn với mô hình AI thực tế thông qua Backend Express (`OpenAI ChatGPT API` hoặc `Google Gemini API`), lưu trữ dữ liệu cá nhân hóa trên SQLite theo từng tài khoản sinh viên.

---

## 1. Tính năng chính

1. **Trang chủ Dashboard**: Thống kê trực tiếp từ cơ sở dữ liệu SQLite (tổng số cuộc hội thoại, tài liệu đã xử lý, bài ôn tập đã tạo, điểm trung bình), ô hỏi nhanh AI và gợi ý học tập.
2. **Trợ lý AI Chat & Lập kế hoạch học tập**: Hội thoại nhiều lượt theo vai trò trợ giảng đại học (giải thích từng bước, ví dụ minh họa, không bịa đặt khi thiếu dữ kiện), lưu lịch sử kèm thời gian, sao chép câu trả lời, gửi lại yêu cầu và xử lý lỗi API minh bạch.
3. **Giải bài tập**: Phân tích đề bài, liệt kê kiến thức liên quan, giải thích phương pháp và trình bày lời giải từng bước (hỗ trợ cả chế độ *Chỉ gợi ý bước* và *Giải chi tiết*).
4. **Hỗ trợ lập trình CNTT**: Hỗ trợ Python, Java, C/C++, JavaScript, PHP, SQL, HTML/CSS cho các tác vụ giải thích mã nguồn, viết chương trình, tìm & sửa lỗi, tối ưu thuật toán và phân tích Big-O, hiển thị code block có nút sao chép.
5. **Tóm tắt tài liệu (`.pdf`, `.docx`, `.txt`)**: Đọc và trích xuất văn bản trên backend (`pdf-parse`, `mammoth`), tạo bản tóm tắt theo mục, danh sách khái niệm cốt lõi và ghi chú ôn thi.
6. **Tạo câu hỏi ôn tập**: Sinh bộ câu hỏi Trắc nghiệm (4 phương án A, B, C, D) hoặc Tự luận theo chủ đề, số lượng và độ khó; làm bài trực tiếp, chấm điểm thang 10 và xem giải thích đáp án.
7. **Học ngoại ngữ**: Dịch Anh ↔ Việt, giải thích ngữ pháp, phân tích từ vựng, tạo ví dụ, luyện hội thoại và sửa lỗi câu văn.
8. **Quản lý lịch sử & Tài khoản**: Đăng ký, đăng nhập (JWT + `bcryptjs`), quên/đổi mật khẩu, chỉnh sửa thông tin cá nhân, tải ảnh đại diện, thông báo, tìm kiếm lịch sử, Light/Dark Mode và cô lập dữ liệu riêng theo tài khoản.

---

## 2. Công nghệ sử dụng

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, React Markdown.
- **Backend**: Node.js, Express.js, TypeScript.
- **Cơ sở dữ liệu**: SQLite (`better-sqlite3`).
- **AI SDK (chạy hoàn toàn trên Backend)**: `openai` (OpenAI ChatGPT API) và `@google/genai` (Google Gemini API).
- **Bảo mật & Xử lý tệp**: `jsonwebtoken`, `bcryptjs`, `multer`, `pdf-parse`, `mammoth`.

---

## 3. Hướng dẫn cài đặt và gắn API AI chi tiết

### Bước 1: Chuẩn bị môi trường
- Cài đặt **Node.js** phiên bản `>= 20.19` hoặc khuyến nghị **Node.js 22 LTS** tại [https://nodejs.org](https://nodejs.org).
- Kiểm tra phiên bản sau khi cài:
  ```bash
  node -v
  npm -v
  ```

### Bước 2: Cài đặt thư viện (Dependencies)
Mở terminal tại thư mục gốc của dự án và chạy:

```bash
npm install
```

### Bước 3: Tạo tệp cấu hình `.env`
Sao chép tệp mẫu `.env.example` thành `.env`:

- **Trên macOS / Linux:**
  ```bash
  cp .env.example .env
  ```
- **Trên Windows (PowerShell):**
  ```powershell
  Copy-Item .env.example .env
  ```

### Bước 4: Lấy và gắn API Key vào tệp `.env`

Mọi API Key đều được lưu **duy nhất trên backend** trong tệp `.env` (tuyệt đối không đưa lên mã nguồn frontend). Bạn có thể chọn **OpenAI (ChatGPT)** hoặc **Google Gemini** (hoặc gắn cả hai; nếu có `OPENAI_API_KEY`, hệ thống tự động ưu tiên dùng ChatGPT).

#### Lựa chọn A: Gắn OpenAI ChatGPT API (Khuyến nghị cho đề tài ChatGPT)
1. Truy cập [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys) và đăng nhập tài khoản OpenAI.
2. Nhấn **Create new secret key**, đặt tên (ví dụ `StudyMate-AI`) và sao chép chuỗi key có dạng `sk-proj-...` (hoặc `sk-...`).
3. Đảm bảo tài khoản OpenAI đã bật Billing / còn hạn mức sử dụng API.
4. Mở tệp `.env` và điền:
   ```env
   OPENAI_API_KEY="sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
   OPENAI_MODEL="gpt-4o-mini"
   PORT=3000
   ```
   *(Bạn có thể đổi `OPENAI_MODEL` sang `gpt-4o` hoặc `gpt-4.1-mini` tùy tài khoản OpenAI.)*

#### Lựa chọn B: Gắn Google Gemini API (Dễ tạo key miễn phí qua Google AI Studio)
1. Truy cập [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey) và đăng nhập tài khoản Google.
2. Nhấn **Create API key**, chọn project và sao chép chuỗi key có dạng `AIza...`.
3. Mở tệp `.env`, để trống `OPENAI_API_KEY` và điền `GEMINI_API_KEY`:
   ```env
   OPENAI_API_KEY=
   GEMINI_API_KEY="AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
   PORT=3000
   ```

> **Lưu ý khi chạy trên Google AI Studio Build**: Bạn không cần sửa tệp `.env` thủ công; chỉ cần gắn `GEMINI_API_KEY` (hoặc `OPENAI_API_KEY`) trong mục **Settings > Secrets**, nền tảng sẽ tự động nạp vào biến môi trường của backend.

### Bước 5: Kiểm tra quy tắc ưu tiên API trên Backend (`server/ai.ts`)
1. Nếu `OPENAI_API_KEY` hợp lệ -> Hệ thống dùng **OpenAI ChatGPT API** (`OPENAI_MODEL` hoặc mặc định `gpt-4o-mini`).
2. Nếu không có `OPENAI_API_KEY` nhưng có `GEMINI_API_KEY` -> Hệ thống dùng **Google Gemini API** (`gemini-4-hydrogen`).
3. Nếu chưa cấu hình cả hai key -> Backend trả về lỗi HTTP `503` kèm thông báo hướng dẫn cấu hình `.env`.

Bạn có thể kiểm tra kết nối AI bằng cách gửi câu hỏi trực tiếp trong mục **Trợ lý AI** hoặc kiểm tra endpoint `GET /api/ai/status`.

---

## 4. Chạy ứng dụng

### Chế độ phát triển (Development)
Chạy lệnh sau để khởi động đồng thời Backend Express + Frontend Vite trên cổng `3000`:

```bash
npm run dev
```

Mở trình duyệt và truy cập: **http://localhost:3000**

### Chế độ Production (Build & Chạy thực tế)
```bash
npm run build
NODE_ENV=production npm start
```
*(Trên Windows PowerShell: `$env:NODE_ENV="production"; npm start`)*

### Kiểm tra kiểu TypeScript (Lint)
```bash
npm run lint
```

---

## 5. Tài khoản sinh viên mẫu & Kiểm thử

Khi khởi động lần đầu, server tự động khởi tạo CSDL SQLite tại `./data/studymate.db` và tạo sẵn một tài khoản sinh viên mẫu với dữ liệu hội thoại, tài liệu và bài ôn tập để kiểm thử:

- **Email**: `sinhvien@studymate.edu.vn`
- **Mật khẩu**: `StudyMate2026!`

Bạn hãy nhập trực tiếp email và mật khẩu trên vào biểu mẫu **Đăng nhập**, hoặc chuyển sang tab **Đăng ký** để tạo nhiều tài khoản riêng biệt và kiểm chứng tính năng cô lập dữ liệu giữa các người dùng.

---

## 6. Xử lý các lỗi thường gặp

| Tình huống lỗi | Nguyên nhân & Cách khắc phục |
| --- | --- |
| **Lỗi `Chưa cấu hình API Key AI trên backend` (503)** | Tệp `.env` chưa có hoặc chưa điền đúng `OPENAI_API_KEY` / `GEMINI_API_KEY`. Hãy kiểm tra lại tệp `.env` ở thư mục gốc và khởi động lại server (`npm run dev`). |
| **Lỗi `API Key AI không hợp lệ` (401/403)** | Chuỗi API Key sai, bị thu hồi hoặc copy thừa khoảng trắng/ngoặc kép. Tạo lại key mới và cập nhật vào `.env`. |
| **Lỗi `Vượt quá giới hạn lượt gọi / Quota` (429)** | Tài khoản OpenAI hết credit hoặc Gemini vượt rate limit phút. Kiểm tra Billing/Quota trên trang quản trị nhà cung cấp. |
| **Lỗi cổng `3000` đã được sử dụng (`EADDRINUSE`)** | Đổi `PORT=3001` trong tệp `.env` hoặc tắt tiến trình đang chiếm cổng 3000. |
| **Không trích xuất được chữ từ tệp PDF** | Tệp PDF là ảnh scan chưa OCR hoặc đang đặt mật khẩu bảo vệ. Hãy dùng PDF có lớp văn bản gốc, chuyển sang `.docx`/`.txt`, hoặc dùng tab **Dán văn bản**. |
| **Lỗi cài đặt `better-sqlite3` trên Windows** | Cài đặt Visual Studio Build Tools (Desktop development with C++) hoặc dùng Node.js 22 LTS bản chính thức để tải prebuilt binary tự động. |
