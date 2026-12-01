import { db, recordStudyHistory, addNotification } from './db.ts';
import { hashPassword } from './auth.ts';

export function seedSampleData(): void {
  const existingUser = db.prepare('SELECT id FROM users LIMIT 1').get() as { id: number } | undefined;
  if (existingUser) {
    // Normalize any legacy demo flags from earlier runs
    db.prepare(`UPDATE messages SET is_demo = 0, provider = 'studymate', model = 'Dữ liệu học tập khởi tạo' WHERE is_demo = 1`).run();
    db.prepare(`UPDATE documents SET is_demo = 0, provider = 'studymate' WHERE is_demo = 1`).run();
    db.prepare(`UPDATE quizzes SET is_demo = 0, provider = 'studymate' WHERE is_demo = 1`).run();
    return;
  }

  const passwordHash = hashPassword('StudyMate2026!');
  const userResult = db
    .prepare(
      `INSERT INTO users (full_name, email, password_hash, student_id, major, university, preferred_language, theme_preference)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      'Nguyễn Minh Tuấn',
      'sinhvien@studymate.edu.vn',
      passwordHash,
      '2024601234',
      'Công nghệ thông tin',
      'Đại học Bách Khoa',
      'vi',
      'light'
    );

  const userId = Number(userResult.lastInsertRowid);

  const conv1 = db
    .prepare(
      `INSERT INTO conversations (user_id, title, mode, metadata_json)
       VALUES (?, ?, ?, ?)`
    )
    .run(
      userId,
      'Giải thích thuật toán tìm kiếm A* (A-Star)',
      'chat',
      JSON.stringify({ subject: 'Nhập môn Trí tuệ nhân tạo' })
    );
  const conv1Id = Number(conv1.lastInsertRowid);

  db.prepare(
    `INSERT INTO messages (conversation_id, role, content, provider, model, is_demo)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(conv1Id, 'user', 'Thuật toán A* hoạt động như thế nào và khác gì với Dijkstra?', 'user', '', 0);

  db.prepare(
    `INSERT INTO messages (conversation_id, role, content, provider, model, is_demo)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    conv1Id,
    'assistant',
    `### 1. Bản chất của thuật toán A*

Thuật toán **A\\*** (A-Star) là thuật toán tìm đường đi ngắn nhất có thông tin (*informed search*) kết hợp ưu điểm của **Dijkstra** (đảm bảo tối ưu) và **Greedy Best-First Search** (định hướng nhanh tới đích nhờ hàm ước lượng).

Hàm đánh giá tại mỗi đỉnh $n$:

$$f(n) = g(n) + h(n)$$

- **$g(n)$**: Chi phí thực tế từ đỉnh xuất phát đến đỉnh $n$.
- **$h(n)$**: Chi phí ước lượng (*heuristic*) từ $n$ đến đích.

### 2. So sánh nhanh với Dijkstra

| Tiêu chí | Dijkstra | A* |
| --- | --- | --- |
| Hàm đánh giá | $f(n) = g(n)$ | $f(n) = g(n) + h(n)$ |
| Hướng tìm kiếm | Lan tỏa mọi hướng | Ưu tiên hướng về đích |
| Tốc độ thực tế | Chậm hơn trên đồ thị lớn | Nhanh hơn rõ rệt nếu $h(n)$ tốt |
| Tính tối ưu | Luôn tối ưu (trọng số $\\ge 0$) | Tối ưu nếu $h(n)$ **chấp nhận được** (*admissible*) |

### 3. Ví dụ minh họa
Khi tìm đường trên bản đồ giữa hai giao lộ, $g(n)$ là quãng đường bạn đã đi theo các con phố, còn $h(n)$ có thể là **khoảng cách đường chim bay (Euclid)** từ vị trí hiện tại tới điểm đến. Nhờ $h(n)$, A\\* không cần dò ngược về phía sau nếu chi phí thực tế tăng cao.`,
    'studymate',
    'Dữ liệu học tập khởi tạo',
    0
  );

  const conv2 = db
    .prepare(
      `INSERT INTO conversations (user_id, title, mode, metadata_json)
       VALUES (?, ?, ?, ?)`
    )
    .run(
      userId,
      'Python: Cài đặt Binary Search & độ phức tạp',
      'coding',
      JSON.stringify({ language: 'Python', action: 'Viết chương trình' })
    );
  const conv2Id = Number(conv2.lastInsertRowid);

  db.prepare(
    `INSERT INTO messages (conversation_id, role, content, provider, model, is_demo)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(conv2Id, 'user', 'Viết hàm tìm kiếm nhị phân bằng Python và giải thích độ phức tạp.', 'user', '', 0);

  db.prepare(
    `INSERT INTO messages (conversation_id, role, content, provider, model, is_demo)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    conv2Id,
    'assistant',
    `Dưới đây là cài đặt chuẩn của thuật toán **Tìm kiếm nhị phân (Binary Search)** trên mảng đã sắp xếp tăng dần:

\`\`\`python
def binary_search(arr: list[int], target: int) -> int:
    left, right = 0, len(arr) - 1

    while left <= right:
        mid = left + (right - left) // 2  # Tránh tràn số ở các ngôn ngữ khác
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            left = mid + 1
        else:
            right = mid - 1

    return -1


if __name__ == "__main__":
    nums = [2, 5, 8, 12, 16, 23, 38, 56]
    print("Vị trí của 23:", binary_search(nums, 23))  # Output: 5
\`\`\`

**Độ phức tạp:**
- Thời gian: $O(\\log n)$ vì mỗi bước chia đôi không gian tìm kiếm.
- Không gian: $O(1)$ do dùng vòng lặp thay vì đệ quy.`,
    'studymate',
    'Dữ liệu học tập khởi tạo',
    0
  );

  const docResult = db
    .prepare(
      `INSERT INTO documents (user_id, file_name, file_type, file_size, extracted_text, summary_markdown, key_concepts_json, revision_notes, provider, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      'Chuong_1_Nhap_mon_Tri_tue_nhan_tao.txt',
      'txt',
      1840,
      'Trí tuệ nhân tạo (AI) nghiên cứu cách xây dựng các tác tử thông minh (Intelligent Agents) có khả năng cảm nhận môi trường thông qua cảm biến và hành động thông qua bộ chấp hành. Bốn hướng tiếp cận chính của AI gồm: Suy nghĩ như người, Hành động như người, Suy nghĩ hợp lý và Hành động hợp lý. Học máy (Machine Learning) là một nhánh quan trọng giúp hệ thống học từ dữ liệu gồm Học có giám sát, Học không giám sát và Học tăng cường.',
      `### Tóm tắt nội dung chính\n\n- **Khái niệm cốt lõi**: Trí tuệ nhân tạo tập trung vào việc thiết kế các **tác tử thông minh (Intelligent Agent)** tương tác với môi trường theo chu trình *Cảm nhận → Suy luận → Hành động*.\n- **4 hướng tiếp cận AI**: Suy nghĩ như người (Cognitive Modeling), Hành động như người (Turing Test), Suy nghĩ hợp lý (Laws of Thought) và Hành động hợp lý (Rational Agent).\n- **Phân nhánh Học máy**: Gồm Học có giám sát (Supervised), Học không giám sát (Unsupervised) và Học tăng cường (Reinforcement Learning).`,
      JSON.stringify([
        {
          term: 'Intelligent Agent (Tác tử thông minh)',
          definition: 'Thực thể cảm nhận môi trường qua sensors và tác động lại qua actuators để đạt mục tiêu.',
        },
        {
          term: 'Turing Test',
          definition: 'Phép thử do Alan Turing đề xuất năm 1950 nhằm đánh giá khả năng biểu hiện hành vi thông minh tương đương con người.',
        },
        {
          term: 'Rational Agent (Tác tử hợp lý)',
          definition: 'Tác tử luôn lựa chọn hành động tối ưu hóa kỳ vọng hiệu năng dựa trên tri thức hiện có.',
        },
      ]),
      'Ghi nhớ sự khác biệt giữa 4 góc nhìn AI (Humanly vs Rationally, Thinking vs Acting) và mô hình PEAS (Performance, Environment, Actuators, Sensors) khi phân tích bài toán thiết kế tác tử.',
      'studymate',
      0
    );
  const docId = Number(docResult.lastInsertRowid);

  const quizResult = db
    .prepare(
      `INSERT INTO quizzes (user_id, topic, difficulty, question_type, question_count, provider, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(userId, 'Nhập môn Trí tuệ nhân tạo & Tìm kiếm Heuristic', 'medium', 'mcq', 3, 'studymate', 0);
  const quizId = Number(quizResult.lastInsertRowid);

  const sampleQuestions = [
    {
      index: 1,
      text: 'Trong mô hình PEAS để mô tả một tác tử thông minh, chữ cái "P" đại diện cho thành phần nào?',
      options: [
        'A. Performance measure (Thước đo hiệu năng)',
        'B. Processing speed (Tốc độ xử lý)',
        'C. Programming language (Ngôn ngữ lập trình)',
        'D. Perception layer (Tầng nhận thức)',
      ],
      correct: 'A',
      explanation: 'PEAS là viết tắt của Performance measure, Environment, Actuators, Sensors.',
    },
    {
      index: 2,
      text: 'Điều kiện để hàm heuristic h(n) giúp thuật toán A* trên cây tìm kiếm đảm bảo tìm ra đường đi tối ưu là gì?',
      options: [
        'A. h(n) luôn lớn hơn chi phí thực tế h*(n)',
        'B. h(n) chấp nhận được (admissible): 0 ≤ h(n) ≤ h*(n)',
        'C. h(n) luôn bằng 0 tại mọi đỉnh',
        'D. h(n) phải là số nguyên dương',
      ],
      correct: 'B',
      explanation: 'Hàm heuristic chấp nhận được không bao giờ đánh giá quá cao chi phí thực tế tới đích h*(n).',
    },
    {
      index: 3,
      text: 'Loại học máy nào sử dụng dữ liệu đầu vào đã được gắn nhãn sẵn để huấn luyện mô hình dự đoán?',
      options: [
        'A. Học không giám sát (Unsupervised Learning)',
        'B. Học tăng cường (Reinforcement Learning)',
        'C. Học có giám sát (Supervised Learning)',
        'D. Tìm kiếm mù (Uninformed Search)',
      ],
      correct: 'C',
      explanation: 'Học có giám sát học ánh xạ từ đầu vào X sang nhãn đầu ra Y từ tập dữ liệu đã gắn nhãn.',
    },
  ];

  const insertQ = db.prepare(
    `INSERT INTO quiz_questions (quiz_id, question_index, question_text, options_json, correct_option, sample_answer, explanation)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const q of sampleQuestions) {
    insertQ.run(quizId, q.index, q.text, JSON.stringify(q.options), q.correct, '', q.explanation);
  }

  db.prepare(
    `INSERT INTO quiz_results (quiz_id, user_id, answers_json, score, correct_count, total_questions)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(quizId, userId, JSON.stringify({ 1: 'A', 2: 'B', 3: 'C' }), 10, 3, 3);

  recordStudyHistory(
    userId,
    'chat',
    'Giải thích thuật toán tìm kiếm A* (A-Star)',
    'So sánh f(n) = g(n) + h(n) với thuật toán Dijkstra.',
    conv1Id
  );
  recordStudyHistory(
    userId,
    'coding',
    'Python: Cài đặt Binary Search & độ phức tạp',
    'Triển khai tìm kiếm nhị phân O(log n) bằng Python.',
    conv2Id
  );
  recordStudyHistory(
    userId,
    'document',
    'Chuong_1_Nhap_mon_Tri_tue_nhan_tao.txt',
    'Tóm tắt khái niệm Tác tử thông minh, Turing Test và Học máy.',
    docId
  );
  recordStudyHistory(
    userId,
    'quiz',
    'Nhập môn Trí tuệ nhân tạo & Tìm kiếm Heuristic',
    'Hoàn thành 3/3 câu hỏi trắc nghiệm (10.0 điểm).',
    quizId
  );

  addNotification(
    userId,
    'Chào mừng đến với StudyMate AI',
    'Tài khoản sinh viên của bạn đã sẵn sàng. Bạn có thể hỏi đáp AI, tải tài liệu PDF/DOCX/TXT hoặc tạo đề ôn tập ngay bây giờ.'
  );
}
