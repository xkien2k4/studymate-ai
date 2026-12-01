import path from 'path';
import { Router } from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import {
  addNotification,
  db,
  recordStudyHistory,
} from '../db.ts';
import { type AuthenticatedRequest, requireAuth } from '../auth.ts';
import {
  AIServiceError,
  type ChatTurn,
  generateChatReply,
  generateQuizQuestions,
  getAIStatus,
  type StudyMode,
  summarizeDocumentContent,
} from '../ai.ts';

const router = Router();

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.pdf', '.docx', '.txt'].includes(ext)) {
      cb(new Error('Định dạng không được hỗ trợ. Vui lòng tải lên tệp .PDF, .DOCX hoặc .TXT (tối đa 10MB).'));
      return;
    }
    cb(null, true);
  },
});

function validateMode(raw: unknown): StudyMode {
  const value = String(raw ?? 'chat');
  if (value === 'homework' || value === 'coding' || value === 'language' || value === 'study_plan') {
    return value;
  }
  return 'chat';
}

function parsePositiveId(raw: unknown): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

function decodeFilename(rawName: string): string {
  try {
    const converted = Buffer.from(rawName, 'latin1').toString('utf8');
    // Keep converted only if it doesn't introduce replacement chars
    if (!converted.includes('\uFFFD') && converted !== rawName && /[À-ỹ]/.test(converted)) {
      return converted;
    }
  } catch {
    // fallback to original name
  }
  return rawName;
}

// Public AI configuration status (never exposes keys)
router.get('/ai/status', (_req, res) => {
  res.json(getAIStatus());
});

// Dashboard stats strictly scoped to current user
router.get('/dashboard/stats', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id;

    const convCount = (
      db.prepare('SELECT COUNT(*) AS count FROM conversations WHERE user_id = ?').get(userId) as { count: number }
    ).count;

    const docCount = (
      db.prepare('SELECT COUNT(*) AS count FROM documents WHERE user_id = ?').get(userId) as { count: number }
    ).count;

    const quizCount = (
      db.prepare('SELECT COUNT(*) AS count FROM quizzes WHERE user_id = ?').get(userId) as { count: number }
    ).count;

    const msgCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM messages m
           JOIN conversations c ON m.conversation_id = c.id
           WHERE c.user_id = ?`
        )
        .get(userId) as { count: number }
    ).count;

    const avgScoreRow = db
      .prepare('SELECT AVG(score) AS avg_score, COUNT(*) AS attempts FROM quiz_results WHERE user_id = ?')
      .get(userId) as { avg_score: number | null; attempts: number };

    const recentConversations = db
      .prepare(
        `SELECT c.id, c.title, c.mode, c.updated_at,
                (SELECT content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message
         FROM conversations c
         WHERE c.user_id = ?
         ORDER BY c.updated_at DESC, c.id DESC
         LIMIT 5`
      )
      .all(userId);

    const recentHistory = db
      .prepare(
        `SELECT id, module_type, title, summary, reference_id, created_at
         FROM study_history
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 8`
      )
      .all(userId);

    const moduleBreakdown = db
      .prepare(
        `SELECT module_type, COUNT(*) AS count
         FROM study_history
         WHERE user_id = ?
         GROUP BY module_type`
      )
      .all(userId);

    res.json({
      totalConversations: convCount,
      totalDocuments: docCount,
      totalQuizzes: quizCount,
      totalMessages: msgCount,
      quizAttempts: avgScoreRow.attempts,
      averageQuizScore: avgScoreRow.avg_score !== null ? Number(avgScoreRow.avg_score.toFixed(1)) : null,
      recentConversations,
      recentHistory,
      moduleBreakdown,
    });
  } catch {
    res.status(500).json({ error: 'Không thể tải dữ liệu thống kê Dashboard.' });
  }
});

// List conversations
router.get('/chat/conversations', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id;
    const mode = req.query.mode ? String(req.query.mode) : '';
    const query = req.query.q ? String(req.query.q).trim() : '';

    let sql = `
      SELECT c.id, c.title, c.mode, c.metadata_json, c.created_at, c.updated_at,
             (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
             (SELECT content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS preview
      FROM conversations c
      WHERE c.user_id = ?
    `;
    const params: Array<string | number> = [userId];

    if (mode && mode !== 'all') {
      sql += ' AND c.mode = ?';
      params.push(mode);
    }
    if (query) {
      sql +=
        ' AND (c.title LIKE ? OR EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id AND m.content LIKE ?))';
      params.push(`%${query}%`, `%${query}%`);
    }

    sql += ' ORDER BY c.updated_at DESC, c.id DESC LIMIT 100';
    const rows = db.prepare(sql).all(...params);
    res.json({ conversations: rows });
  } catch {
    res.status(500).json({ error: 'Không thể tải danh sách hội thoại.' });
  }
});

// Create conversation
router.post('/chat/conversations', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id;
    const mode = validateMode(req.body?.mode);
    const title = String(req.body?.title ?? '').trim() || 'Cuộc hội thoại mới';
    const metadataJson = JSON.stringify(
      req.body?.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {}
    );

    const result = db
      .prepare(`INSERT INTO conversations (user_id, title, mode, metadata_json) VALUES (?, ?, ?, ?)`)
      .run(userId, title.slice(0, 140), mode, metadataJson);

    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ conversation: conv });
  } catch {
    res.status(500).json({ error: 'Không thể tạo cuộc hội thoại mới.' });
  }
});

// Get conversation detail with ownership check
router.get('/chat/conversations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const convId = parsePositiveId(req.params.id);
  if (!convId) {
    res.status(400).json({ error: 'Mã cuộc hội thoại không hợp lệ.' });
    return;
  }

  const conv = db
    .prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?')
    .get(convId, req.user!.id);

  if (!conv) {
    res.status(404).json({ error: 'Không tìm thấy cuộc hội thoại hoặc bạn không có quyền truy cập.' });
    return;
  }

  const messages = db
    .prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC')
    .all(convId);

  res.json({ conversation: conv, messages });
});

// Delete conversation with ownership check
router.delete('/chat/conversations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const convId = parsePositiveId(req.params.id);
  if (!convId) {
    res.status(400).json({ error: 'Mã cuộc hội thoại không hợp lệ.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM conversations WHERE id = ? AND user_id = ?')
    .get(convId, req.user!.id);

  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy cuộc hội thoại.' });
    return;
  }

  db.prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?').run(convId, req.user!.id);
  db.prepare(
    `DELETE FROM study_history WHERE user_id = ? AND reference_id = ? AND module_type IN ('chat', 'homework', 'coding', 'language', 'study_plan')`
  ).run(req.user!.id, convId);
  res.json({ success: true });
});

// Send message to a conversation (or auto-create if id === 'new')
router.post('/chat/conversations/:id/messages', requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const content = String(req.body?.content ?? '').trim();
  const mode = validateMode(req.body?.mode);
  const extraContext =
    req.body?.extraContext && typeof req.body.extraContext === 'object'
      ? (req.body.extraContext as Record<string, string>)
      : {};

  if (!content) {
    res.status(400).json({ error: 'Vui lòng nhập nội dung câu hỏi trước khi gửi.' });
    return;
  }

  let convId: number;
  let convMode: StudyMode = mode;

  if (req.params.id === 'new') {
    const autoTitle = content.replace(/\s+/g, ' ').slice(0, 70) + (content.length > 70 ? '...' : '');
    const created = db
      .prepare('INSERT INTO conversations (user_id, title, mode, metadata_json) VALUES (?, ?, ?, ?)')
      .run(userId, autoTitle, mode, JSON.stringify(extraContext));
    convId = Number(created.lastInsertRowid);
  } else {
    const parsedId = parsePositiveId(req.params.id);
    if (!parsedId) {
      res.status(400).json({ error: 'Mã cuộc hội thoại không hợp lệ.' });
      return;
    }
    convId = parsedId;
    const conv = db
      .prepare('SELECT id, mode, title FROM conversations WHERE id = ? AND user_id = ?')
      .get(convId, userId) as { id: number; mode: string; title: string } | undefined;

    if (!conv) {
      res.status(404).json({ error: 'Cuộc hội thoại không tồn tại hoặc không thuộc tài khoản của bạn.' });
      return;
    }
    convMode = validateMode(conv.mode);
  }

  const prevRows = db
    .prepare('SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY id ASC LIMIT 14')
    .all(convId) as Array<{ role: 'user' | 'assistant'; content: string }>;

  const userMsgInsert = db
    .prepare(
      `INSERT INTO messages (conversation_id, role, content, provider, model, is_demo)
       VALUES (?, 'user', ?, 'user', '', 0)`
    )
    .run(convId, content);

  const userMessage = db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(userMsgInsert.lastInsertRowid));

  if (prevRows.length === 0) {
    const autoTitle = content.replace(/\s+/g, ' ').slice(0, 72) + (content.length > 72 ? '...' : '');
    db.prepare(`UPDATE conversations SET title = ?, updated_at = datetime('now') WHERE id = ?`).run(autoTitle, convId);
    recordStudyHistory(userId, convMode, autoTitle, content.slice(0, 180), convId);
  } else {
    db.prepare(`UPDATE conversations SET updated_at = datetime('now') WHERE id = ?`).run(convId);
  }

  try {
    const history: ChatTurn[] = prevRows.map((r) => ({ role: r.role, content: r.content }));
    const aiResult = await generateChatReply({
      mode: convMode,
      history,
      userMessage: content,
      extraContext,
    });

    const aiMsgInsert = db
      .prepare(
        `INSERT INTO messages (conversation_id, role, content, provider, model, is_demo)
         VALUES (?, 'assistant', ?, ?, ?, 0)`
      )
      .run(convId, aiResult.content, aiResult.provider, aiResult.model);

    const assistantMessage = db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(aiMsgInsert.lastInsertRowid));
    const convRow = db.prepare('SELECT * FROM conversations WHERE id = ?').get(convId);

    res.json({
      conversationId: convId,
      conversation: convRow,
      userMessage,
      assistantMessage,
    });
  } catch (err) {
    const statusCode = err instanceof AIServiceError ? err.statusCode : 502;
    const errorCode = err instanceof AIServiceError ? err.code : 'AI_UPSTREAM_ERROR';
    const errorMessage = err instanceof Error ? err.message : 'Không thể kết nối tới mô hình AI.';

    res.status(statusCode).json({
      error: errorMessage,
      code: errorCode,
      conversationId: convId,
      userMessage,
    });
  }
});

// Retry last user prompt in conversation
router.post('/chat/conversations/:id/retry', requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const convId = parsePositiveId(req.params.id);
  if (!convId) {
    res.status(400).json({ error: 'Mã cuộc hội thoại không hợp lệ.' });
    return;
  }

  const extraContext =
    req.body?.extraContext && typeof req.body.extraContext === 'object'
      ? (req.body.extraContext as Record<string, string>)
      : {};

  const conv = db
    .prepare('SELECT id, mode FROM conversations WHERE id = ? AND user_id = ?')
    .get(convId, userId) as { id: number; mode: string } | undefined;

  if (!conv) {
    res.status(404).json({ error: 'Không tìm thấy cuộc hội thoại.' });
    return;
  }

  const allMessages = db
    .prepare('SELECT id, role, content FROM messages WHERE conversation_id = ? ORDER BY id ASC')
    .all(convId) as Array<{ id: number; role: 'user' | 'assistant'; content: string }>;

  const lastUserIdx = [...allMessages].reverse().findIndex((m) => m.role === 'user');
  if (lastUserIdx === -1) {
    res.status(400).json({ error: 'Không có câu hỏi nào để gửi lại.' });
    return;
  }

  const targetIndex = allMessages.length - 1 - lastUserIdx;
  const lastUserMsg = allMessages[targetIndex];
  const priorHistory: ChatTurn[] = allMessages
    .slice(0, targetIndex)
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content }));

  try {
    const aiResult = await generateChatReply({
      mode: validateMode(conv.mode),
      history: priorHistory,
      userMessage: lastUserMsg.content,
      extraContext,
    });

    const aiMsgInsert = db
      .prepare(
        `INSERT INTO messages (conversation_id, role, content, provider, model, is_demo)
         VALUES (?, 'assistant', ?, ?, ?, 0)`
      )
      .run(convId, aiResult.content, aiResult.provider, aiResult.model);

    db.prepare(`UPDATE conversations SET updated_at = datetime('now') WHERE id = ?`).run(convId);

    const assistantMessage = db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(aiMsgInsert.lastInsertRowid));
    res.json({ assistantMessage });
  } catch (err) {
    const statusCode = err instanceof AIServiceError ? err.statusCode : 502;
    const errorCode = err instanceof AIServiceError ? err.code : 'AI_UPSTREAM_ERROR';
    const errorMessage = err instanceof Error ? err.message : 'Gửi lại yêu cầu thất bại.';
    res.status(statusCode).json({ error: errorMessage, code: errorCode });
  }
});

// Document Summarizer: upload PDF / DOCX / TXT or raw text
router.post('/documents/summarize', requireAuth, (req: AuthenticatedRequest, res) => {
  documentUpload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      const msg =
        uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE'
          ? 'Tệp tải lên vượt quá dung lượng tối đa 10MB.'
          : uploadErr instanceof Error
            ? uploadErr.message
            : 'Tải lên tài liệu thất bại.';
      res.status(400).json({ error: msg });
      return;
    }

    const userId = req.user!.id;
    const pastedText = String(req.body?.rawText ?? '').trim();
    const customTitle = String(req.body?.title ?? '').trim();

    let fileName = customTitle || 'Van_ban_hoc_tap.txt';
    let fileType: 'pdf' | 'docx' | 'txt' = 'txt';
    let fileSize = 0;
    let extractedText = '';

    try {
      if (req.file) {
        fileName = decodeFilename(req.file.originalname);
        fileSize = req.file.size;
        const ext = path.extname(fileName).toLowerCase();

        if (ext === '.pdf') {
          fileType = 'pdf';
          const parser = new PDFParse({ data: req.file.buffer });
          try {
            const parsed = await parser.getText();
            extractedText = (parsed.text ?? '').trim();
          } catch (pdfErr) {
            const errName = pdfErr instanceof Error ? pdfErr.name : '';
            if (errName.includes('Password')) {
              res.status(400).json({ error: 'Tệp PDF đang được đặt mật khẩu bảo vệ nên không thể trích xuất.' });
              return;
            }
            res.status(400).json({ error: 'Không thể đọc tệp PDF này. Vui lòng kiểm tra lại định dạng tệp.' });
            return;
          } finally {
            await parser.destroy().catch(() => {});
          }
        } else if (ext === '.docx') {
          fileType = 'docx';
          const parsed = await mammoth.extractRawText({ buffer: req.file.buffer });
          extractedText = (parsed.value ?? '').trim();
        } else {
          fileType = 'txt';
          extractedText = req.file.buffer.toString('utf-8').trim();
        }
      } else if (pastedText) {
        extractedText = pastedText;
        fileSize = Buffer.byteLength(pastedText, 'utf-8');
      } else {
        res.status(400).json({ error: 'Vui lòng tải lên tệp PDF, DOCX, TXT hoặc dán nội dung tài liệu.' });
        return;
      }

      if (extractedText.length < 30) {
        res.status(400).json({
          error:
            'Nội dung văn bản trích xuất quá ngắn hoặc tệp PDF là bản scan hình ảnh không có lớp chữ. Vui lòng thử tài liệu khác hoặc dán nội dung văn bản.',
        });
        return;
      }

      const summary = await summarizeDocumentContent({
        fileName,
        content: extractedText,
      });

      const insertResult = db
        .prepare(
          `INSERT INTO documents (user_id, file_name, file_type, file_size, extracted_text, summary_markdown, key_concepts_json, revision_notes, provider, is_demo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
        )
        .run(
          userId,
          fileName,
          fileType,
          fileSize,
          extractedText.slice(0, 60000),
          summary.summaryMarkdown,
          JSON.stringify(summary.keyConcepts),
          summary.revisionNotes,
          summary.provider
        );

      const docId = Number(insertResult.lastInsertRowid);
      recordStudyHistory(
        userId,
        'document',
        fileName,
        `Tóm tắt tài liệu ${fileType.toUpperCase()} (${summary.keyConcepts.length} khái niệm cốt lõi).`,
        docId
      );
      addNotification(
        userId,
        'Đã tóm tắt tài liệu',
        `Tài liệu "${fileName}" đã được trích xuất và tóm tắt xong.`
      );

      const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(docId);
      res.status(201).json({ document: doc });
    } catch (err) {
      if (err instanceof AIServiceError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : 'Không thể xử lý tài liệu.';
      res.status(500).json({ error: `Lỗi trích xuất hoặc tóm tắt tài liệu: ${message}` });
    }
  });
});

router.get('/documents', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT id, file_name, file_type, file_size, summary_markdown, key_concepts_json, revision_notes, provider, created_at
       FROM documents WHERE user_id = ? ORDER BY id DESC`
    )
    .all(req.user!.id);
  res.json({ documents: rows });
});

router.get('/documents/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const docId = parsePositiveId(req.params.id);
  if (!docId) {
    res.status(400).json({ error: 'Mã tài liệu không hợp lệ.' });
    return;
  }

  const doc = db
    .prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?')
    .get(docId, req.user!.id);

  if (!doc) {
    res.status(404).json({ error: 'Không tìm thấy tài liệu.' });
    return;
  }
  res.json({ document: doc });
});

router.delete('/documents/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const docId = parsePositiveId(req.params.id);
  if (!docId) {
    res.status(400).json({ error: 'Mã tài liệu không hợp lệ.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM documents WHERE id = ? AND user_id = ?').get(docId, req.user!.id);
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy tài liệu.' });
    return;
  }
  db.prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(docId, req.user!.id);
  db.prepare(`DELETE FROM study_history WHERE user_id = ? AND module_type = 'document' AND reference_id = ?`).run(
    req.user!.id,
    docId
  );
  res.json({ success: true });
});

// Quiz Generator & Runner
router.post('/quizzes/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const topic = String(req.body?.topic ?? '').trim();
  const rawDifficulty = String(req.body?.difficulty ?? 'medium');
  const difficulty = rawDifficulty === 'easy' || rawDifficulty === 'hard' ? rawDifficulty : 'medium';
  const questionType = req.body?.questionType === 'essay' ? 'essay' : 'mcq';
  const count = Math.min(20, Math.max(1, Number(req.body?.count ?? 5) || 5));

  if (!topic || topic.length < 2) {
    res.status(400).json({ error: 'Vui lòng nhập chủ đề ôn tập.' });
    return;
  }

  try {
    const generated = await generateQuizQuestions({
      topic,
      difficulty,
      questionType,
      count,
    });

    const quizInsert = db
      .prepare(
        `INSERT INTO quizzes (user_id, topic, difficulty, question_type, question_count, provider, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, 0)`
      )
      .run(userId, topic, difficulty, questionType, generated.questions.length, generated.provider);

    const quizId = Number(quizInsert.lastInsertRowid);
    const insertQ = db.prepare(
      `INSERT INTO quiz_questions (quiz_id, question_index, question_text, options_json, correct_option, sample_answer, explanation)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    for (const q of generated.questions) {
      insertQ.run(
        quizId,
        q.questionIndex,
        q.questionText,
        JSON.stringify(q.options),
        q.correctOption,
        q.sampleAnswer,
        q.explanation
      );
    }

    recordStudyHistory(
      userId,
      'quiz',
      topic,
      `Tạo bộ ${generated.questions.length} câu hỏi ${questionType === 'mcq' ? 'trắc nghiệm' : 'tự luận'} (${difficulty}).`,
      quizId
    );

    const quiz = db.prepare('SELECT * FROM quizzes WHERE id = ?').get(quizId);
    const questions = db.prepare('SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY question_index ASC').all(quizId);

    res.status(201).json({ quiz, questions });
  } catch (err) {
    if (err instanceof AIServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Không thể tạo bộ câu hỏi ôn tập.';
    res.status(502).json({ error: msg });
  }
});

router.get('/quizzes', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const rows = db
    .prepare(
      `SELECT q.*,
              (SELECT score FROM quiz_results r WHERE r.quiz_id = q.id AND r.user_id = ? ORDER BY r.id DESC LIMIT 1) AS latest_score,
              (SELECT COUNT(*) FROM quiz_results r WHERE r.quiz_id = q.id AND r.user_id = ?) AS attempts
       FROM quizzes q
       WHERE q.user_id = ?
       ORDER BY q.id DESC`
    )
    .all(userId, userId, userId);
  res.json({ quizzes: rows });
});

router.get('/quizzes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const quizId = parsePositiveId(req.params.id);
  if (!quizId) {
    res.status(400).json({ error: 'Mã bài ôn tập không hợp lệ.' });
    return;
  }

  const quiz = db.prepare('SELECT * FROM quizzes WHERE id = ? AND user_id = ?').get(quizId, req.user!.id);
  if (!quiz) {
    res.status(404).json({ error: 'Không tìm thấy bộ câu hỏi ôn tập.' });
    return;
  }

  const questions = db
    .prepare('SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY question_index ASC')
    .all(quizId);
  const results = db
    .prepare('SELECT * FROM quiz_results WHERE quiz_id = ? AND user_id = ? ORDER BY id DESC LIMIT 10')
    .all(quizId, req.user!.id);

  res.json({ quiz, questions, results });
});

router.post('/quizzes/:id/submit', requireAuth, (req: AuthenticatedRequest, res) => {
  const quizId = parsePositiveId(req.params.id);
  if (!quizId) {
    res.status(400).json({ error: 'Mã bài ôn tập không hợp lệ.' });
    return;
  }

  const userId = req.user!.id;
  const quiz = db.prepare('SELECT * FROM quizzes WHERE id = ? AND user_id = ?').get(quizId, userId) as
    | { id: number; topic: string; question_type: string }
    | undefined;

  if (!quiz) {
    res.status(404).json({ error: 'Không tìm thấy bài ôn tập.' });
    return;
  }

  const answers = (req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {}) as Record<
    string,
    string
  >;

  const questions = db
    .prepare('SELECT * FROM quiz_questions WHERE quiz_id = ? ORDER BY question_index ASC')
    .all(quizId) as Array<{
    id: number;
    question_index: number;
    correct_option: string;
    explanation: string;
    sample_answer: string;
  }>;

  let correctCount = 0;
  const totalQuestions = questions.length;

  if (quiz.question_type === 'mcq') {
    for (const q of questions) {
      const selected = String(answers[String(q.question_index)] ?? '').trim().toUpperCase();
      if (selected && selected === q.correct_option.toUpperCase()) {
        correctCount += 1;
      }
    }
  } else {
    for (const q of questions) {
      if (String(answers[String(q.question_index)] ?? '').trim().length > 0) {
        correctCount += 1;
      }
    }
  }

  const score = totalQuestions > 0 ? Number(((correctCount / totalQuestions) * 10).toFixed(1)) : 0;

  const resultInsert = db
    .prepare(
      `INSERT INTO quiz_results (quiz_id, user_id, answers_json, score, correct_count, total_questions)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(quizId, userId, JSON.stringify(answers), score, correctCount, totalQuestions);

  addNotification(
    userId,
    'Hoàn thành bài ôn tập',
    quiz.question_type === 'mcq'
      ? `Chủ đề "${quiz.topic}": Đạt ${score}/10 điểm (${correctCount}/${totalQuestions} câu đúng).`
      : `Đã hoàn thành bài tự luyện chủ đề "${quiz.topic}".`
  );

  const result = db.prepare('SELECT * FROM quiz_results WHERE id = ?').get(Number(resultInsert.lastInsertRowid));
  res.json({ result, questions });
});

router.delete('/quizzes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const quizId = parsePositiveId(req.params.id);
  if (!quizId) {
    res.status(400).json({ error: 'Mã bài ôn tập không hợp lệ.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM quizzes WHERE id = ? AND user_id = ?').get(quizId, req.user!.id);
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy bài ôn tập.' });
    return;
  }
  db.prepare('DELETE FROM quizzes WHERE id = ? AND user_id = ?').run(quizId, req.user!.id);
  db.prepare(`DELETE FROM study_history WHERE user_id = ? AND module_type = 'quiz' AND reference_id = ?`).run(
    req.user!.id,
    quizId
  );
  res.json({ success: true });
});

// Unified Study History
router.get('/history', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const moduleType = req.query.module ? String(req.query.module) : '';
  const query = req.query.q ? String(req.query.q).trim() : '';

  let sql = 'SELECT * FROM study_history WHERE user_id = ?';
  const params: Array<string | number> = [userId];

  if (moduleType && moduleType !== 'all') {
    sql += ' AND module_type = ?';
    params.push(moduleType);
  }
  if (query) {
    sql += ' AND (title LIKE ? OR summary LIKE ?)';
    params.push(`%${query}%`, `%${query}%`);
  }

  sql += ' ORDER BY id DESC LIMIT 150';
  const rows = db.prepare(sql).all(...params);
  res.json({ history: rows });
});

router.delete('/history/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Mã lịch sử không hợp lệ.' });
    return;
  }
  db.prepare('DELETE FROM study_history WHERE id = ? AND user_id = ?').run(id, req.user!.id);
  res.json({ success: true });
});

export default router;
