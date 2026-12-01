import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import OpenAI from 'openai';

export type StudyMode = 'chat' | 'homework' | 'coding' | 'language' | 'study_plan';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AIStatus {
  hasOpenAI: boolean;
  hasGemini: boolean;
  activeProvider: 'openai' | 'gemini' | 'none';
  model: string;
}

export interface AITextResult {
  content: string;
  provider: 'openai' | 'gemini';
  model: string;
}

export interface DocumentSummaryResult {
  summaryMarkdown: string;
  keyConcepts: Array<{ term: string; definition: string }>;
  revisionNotes: string;
  provider: 'openai' | 'gemini';
  model: string;
}

export interface GeneratedQuizQuestion {
  questionIndex: number;
  questionText: string;
  options: string[];
  correctOption: 'A' | 'B' | 'C' | 'D' | '';
  sampleAnswer: string;
  explanation: string;
}

export interface QuizGenerationResult {
  questions: GeneratedQuizQuestion[];
  provider: 'openai' | 'gemini';
  model: string;
}

export class AIServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 502, code = 'AI_UPSTREAM_ERROR') {
    super(message);
    this.name = 'AIServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const AI_TIMEOUT_MS = 45000;

function isRealKey(val: string | undefined, placeholder: string): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  return trimmed.length > 8 && trimmed !== placeholder;
}

export function getAIStatus(): AIStatus {
  const hasOpenAI = isRealKey(process.env.OPENAI_API_KEY, 'MY_OPENAI_API_KEY');
  const hasGemini = isRealKey(process.env.GEMINI_API_KEY, 'MY_GEMINI_API_KEY');

  if (hasOpenAI) {
    return {
      hasOpenAI,
      hasGemini,
      activeProvider: 'openai',
      model: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
    };
  }
  if (hasGemini) {
    return {
      hasOpenAI,
      hasGemini,
      activeProvider: 'gemini',
      model: 'gemini-4-hydrogen',
    };
  }
  return {
    hasOpenAI: false,
    hasGemini: false,
    activeProvider: 'none',
    model: 'Chưa cấu hình API Key',
  };
}

function getOpenAIClient(): OpenAI {
  return new OpenAI({
    apiKey: process.env.OPENAI_API_KEY!.trim(),
    timeout: AI_TIMEOUT_MS,
  });
}

function getGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSystemInstruction(mode: StudyMode, extraContext?: Record<string, string>): string {
  const baseRole = `Bạn là StudyMate AI — trợ giảng đại học thông minh dành cho sinh viên Việt Nam (đặc biệt ngành Công nghệ thông tin).
Nguyên tắc sư phạm bắt buộc:
- Giải thích rõ ràng, mạch lạc bằng tiếng Việt (hoặc tiếng Anh khi người dùng yêu cầu).
- Chia nhỏ kiến thức phức tạp thành từng bước logic.
- Luôn kèm ví dụ minh họa trực quan, thực tế.
- Giúp sinh viên hiểu bản chất vấn đề thay vì học thuộc lòng đáp án.
- Nếu thông tin chưa chắc chắn hoặc thiếu dữ kiện từ đề bài, hãy nói rõ thay vì tự suy diễn hay bịa đặt.`;

  if (mode === 'homework') {
    const subject = extraContext?.subject ? `Môn học: ${extraContext.subject}.` : '';
    const hintOnly =
      extraContext?.stepMode === 'hint'
        ? 'Sinh viên đang chọn chế độ GỢI Ý TỪNG BƯỚC: hãy gợi ý hướng tư duy và công thức cần dùng trước, không đưa thẳng kết quả cuối trừ khi được hỏi tiếp.'
        : 'Hãy trình bày đầy đủ theo cấu trúc 5 phần rõ ràng: (1) Phân tích đề bài & dữ kiện, (2) Kiến thức & định lý liên quan, (3) Lý do lựa chọn phương pháp giải, (4) Lời giải chi tiết từng bước, (5) Đáp án tham khảo & lưu ý kiểm tra.';
    return `${baseRole}\n\nVai trò chuyên biệt: Trợ giảng Giải bài tập.\n${subject}\n${hintOnly}`;
  }

  if (mode === 'coding') {
    const lang = extraContext?.language ? `Ngôn ngữ lập trình trọng tâm: ${extraContext.language}.` : '';
    const action = extraContext?.action ? `Nhiệm vụ chính: ${extraContext.action}.` : '';
    return `${baseRole}\n\nVai trò chuyên biệt: Cố vấn Lập trình & Thuật toán cho sinh viên CNTT.
${lang}
${action}
Yêu cầu định dạng:
- Mọi đoạn mã nguồn BẮT BUỘC đặt trong fenced code block chuẩn Markdown kèm tên ngôn ngữ (ví dụ: \`\`\`python ... \`\`\`).
- Khi sửa lỗi: chỉ rõ dòng/nguyên nhân gây lỗi, giải thích cơ chế, sau đó mới đưa code đã sửa.
- Khi viết thuật toán: phân tích độ phức tạp Thời gian & Không gian (Big-O) và trường hợp biên (edge cases).`;
  }

  if (mode === 'language') {
    const langTask = extraContext?.task ? `Chế độ luyện tập: ${extraContext.task}.` : '';
    return `${baseRole}\n\nVai trò chuyên biệt: Giảng viên Tiếng Anh học thuật & Tiếng Anh chuyên ngành CNTT.
${langTask}
Yêu cầu:
- Dịch tự nhiên, chuẩn ngữ cảnh học thuật/công nghệ.
- Phân tích cấu trúc ngữ pháp quan trọng, từ vựng cốt lõi (kèm phiên âm/từ loại nếu hữu ích) và collocations.
- Nếu là sửa lỗi câu văn: chỉ ra lỗi sai, giải thích vì sao sai, và đề xuất 2 phương án viết lại tự nhiên hơn.
- Nếu là luyện hội thoại: phản hồi bằng tiếng Anh tự nhiên (kèm giải thích ngắn bằng tiếng Việt bên dưới nếu cần) và đặt 1 câu hỏi mở để sinh viên luyện tập tiếp.`;
  }

  if (mode === 'study_plan') {
    return `${baseRole}\n\nVai trò chuyên biệt: Cố vấn Lập kế hoạch học tập đại học.
Hãy xây dựng lộ trình học tập thực tế theo từng tuần/buổi, nêu rõ mục tiêu đầu ra, tài liệu tham khảo uy tín và phương pháp tự kiểm tra kiến thức (Active Recall / Spaced Repetition).`;
  }

  return baseRole;
}

async function withTimeout<T>(promise: Promise<T>, ms = AI_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new AIServiceError('Kết nối tới mô hình AI quá thời gian chờ. Vui lòng thử lại.', 504, 'AI_NETWORK_TIMEOUT'));
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await withTimeout(fn());
  } catch (err: unknown) {
    if (err instanceof AIServiceError && err.code === 'AI_NETWORK_TIMEOUT') {
      throw err;
    }
    const message = err instanceof Error ? err.message : String(err);
    const isTransient = message.includes('429') || message.includes('503');
    if (isTransient) {
      await new Promise((r) => setTimeout(r, 800));
      return await withTimeout(fn());
    }
    throw err;
  }
}

function mapUpstreamError(err: unknown): AIServiceError {
  if (err instanceof AIServiceError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('401') ||
    lower.includes('incorrect api key') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return new AIServiceError(
      'API Key AI không hợp lệ hoặc bị từ chối quyền truy cập. Vui lòng kiểm tra OPENAI_API_KEY / GEMINI_API_KEY trong tệp .env trên backend.',
      401,
      'AI_KEY_INVALID'
    );
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return new AIServiceError(
      'Hệ thống AI đang vượt quá giới hạn lượt gọi (Quota/Rate Limit). Vui lòng thử lại sau ít phút.',
      429,
      'AI_QUOTA_EXCEEDED'
    );
  }
  if (
    lower.includes('timeout') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('fetch failed') ||
    lower.includes('network')
  ) {
    return new AIServiceError(
      'Không thể kết nối tới máy chủ AI do lỗi mạng hoặc quá thời gian chờ. Vui lòng kiểm tra kết nối Internet và thử lại.',
      504,
      'AI_NETWORK_TIMEOUT'
    );
  }
  return new AIServiceError(`Lỗi xử lý từ dịch vụ AI: ${msg.slice(0, 220)}`, 502, 'AI_UPSTREAM_ERROR');
}

export async function generateChatReply(params: {
  mode: StudyMode;
  history: ChatTurn[];
  userMessage: string;
  extraContext?: Record<string, string>;
}): Promise<AITextResult> {
  const status = getAIStatus();
  if (status.activeProvider === 'none') {
    throw new AIServiceError(
      'Chưa cấu hình API Key AI trên backend. Vui lòng thêm OPENAI_API_KEY hoặc GEMINI_API_KEY vào tệp .env (xem hướng dẫn trong README.md).',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  const systemInstruction = buildSystemInstruction(params.mode, params.extraContext);

  try {
    if (status.activeProvider === 'openai') {
      const openai = getOpenAIClient();
      const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        { role: 'system', content: systemInstruction },
        ...params.history.slice(-12).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: params.userMessage },
      ];

      const completion = await withRetry(() =>
        openai.chat.completions.create({
          model: status.model,
          messages,
        })
      );
      const text = completion.choices[0]?.message?.content?.trim();
      if (!text) {
        throw new AIServiceError('Mô hình OpenAI trả về phản hồi rỗng.', 502, 'AI_EMPTY_RESPONSE');
      }
      return {
        content: text,
        provider: 'openai',
        model: status.model,
      };
    }

    const ai = getGeminiClient();
    const contents = [
      ...params.history.slice(-12).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      { role: 'user', parts: [{ text: params.userMessage }] },
    ];

    const thinkingLevel =
      params.mode === 'homework' || params.mode === 'coding' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: status.model,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel },
        },
      })
    );
    const text = response.text?.trim();
    if (!text) {
      throw new AIServiceError('Mô hình Gemini trả về phản hồi rỗng.', 502, 'AI_EMPTY_RESPONSE');
    }
    return {
      content: text,
      provider: 'gemini',
      model: status.model,
    };
  } catch (err) {
    throw mapUpstreamError(err);
  }
}

export async function summarizeDocumentContent(params: {
  fileName: string;
  content: string;
}): Promise<DocumentSummaryResult> {
  const truncated = params.content.slice(0, 28000);
  const status = getAIStatus();

  if (status.activeProvider === 'none') {
    throw new AIServiceError(
      'Chưa cấu hình API Key AI trên backend. Vui lòng thêm OPENAI_API_KEY hoặc GEMINI_API_KEY vào tệp .env để tóm tắt tài liệu.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  const prompt = `Hãy phân tích và tóm tắt tài liệu học tập "${params.fileName}" dưới đây cho sinh viên đại học.
Trả về kết quả JSON hợp lệ gồm đúng 3 trường:
1. "summaryMarkdown": Chuỗi Markdown trình bày tóm tắt tổng quan và phân chia thành các mục kiến thức quan trọng (dùng tiêu đề ### và gạch đầu dòng rõ ràng).
2. "keyConcepts": Mảng các object { "term": "Tên khái niệm", "definition": "Định nghĩa ngắn gọn, dễ hiểu" } (từ 3 đến 8 khái niệm cốt lõi nhất trong tài liệu).
3. "revisionNotes": Chuỗi Markdown tóm lược những điểm trọng tâm cần ghi nhớ khi ôn thi và lưu ý hay nhầm lẫn.

Nội dung tài liệu:
"""
${truncated}
"""`;

  try {
    if (status.activeProvider === 'openai') {
      const openai = getOpenAIClient();
      const completion = await withRetry(() =>
        openai.chat.completions.create({
          model: status.model,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'Bạn là trợ giảng đại học chuyên hệ thống hóa tài liệu học tập. Luôn trả về JSON hợp lệ bằng tiếng Việt, chỉ dựa trên nội dung tài liệu được cung cấp.',
            },
            { role: 'user', content: prompt },
          ],
        })
      );
      const raw = completion.choices[0]?.message?.content ?? '{}';
      const parsed = JSON.parse(raw) as {
        summaryMarkdown?: string;
        keyConcepts?: Array<{ term: string; definition: string }>;
        revisionNotes?: string;
      };
      return {
        summaryMarkdown: parsed.summaryMarkdown || 'Không trích xuất được phần tóm tắt.',
        keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts : [],
        revisionNotes: parsed.revisionNotes || '',
        provider: 'openai',
        model: status.model,
      };
    }

    const ai = getGeminiClient();
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: status.model,
        contents: prompt,
        config: {
          systemInstruction:
            'Bạn là trợ giảng đại học chuyên hệ thống hóa tài liệu học tập. Chỉ trích xuất và tổng hợp từ nội dung tài liệu được cung cấp.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summaryMarkdown: { type: Type.STRING },
              keyConcepts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    term: { type: Type.STRING },
                    definition: { type: Type.STRING },
                  },
                },
              },
              revisionNotes: { type: Type.STRING },
            },
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      summaryMarkdown?: string;
      keyConcepts?: Array<{ term: string; definition: string }>;
      revisionNotes?: string;
    };

    return {
      summaryMarkdown: parsed.summaryMarkdown || 'Không trích xuất được phần tóm tắt.',
      keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts : [],
      revisionNotes: parsed.revisionNotes || '',
      provider: 'gemini',
      model: status.model,
    };
  } catch (err) {
    throw mapUpstreamError(err);
  }
}

export async function generateQuizQuestions(params: {
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  questionType: 'mcq' | 'essay';
  count: number;
}): Promise<QuizGenerationResult> {
  const status = getAIStatus();
  if (status.activeProvider === 'none') {
    throw new AIServiceError(
      'Chưa cấu hình API Key AI trên backend. Vui lòng thêm OPENAI_API_KEY hoặc GEMINI_API_KEY vào tệp .env để tạo bộ câu hỏi ôn tập.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  const diffLabel =
    params.difficulty === 'easy'
      ? 'Dễ (nhận biết, thông hiểu)'
      : params.difficulty === 'hard'
        ? 'Khó (vận dụng cao, phân tích)'
        : 'Trung bình (thông hiểu, vận dụng)';

  const prompt =
    params.questionType === 'mcq'
      ? `Hãy tạo đúng ${params.count} câu hỏi TRẮC NGHIỆM ôn tập đại học về chủ đề: "${params.topic}".
Mức độ: ${diffLabel}.
Yêu cầu nghiêm ngặt cho từng câu:
- Có đúng 4 phương án ở mảng "options" theo định dạng bắt đầu bằng "A. ...", "B. ...", "C. ...", "D. ...".
- Chỉ có MỘT đáp án đúng duy nhất trong "correctOption" ("A", "B", "C", hoặc "D").
- Có "explanation" giải thích rõ vì sao đáp án đó đúng và giúp sinh viên hiểu bản chất.
Trả về JSON có khóa "questions" là mảng ${params.count} phần tử.`
      : `Hãy tạo đúng ${params.count} câu hỏi TỰ LUẬN ôn tập đại học về chủ đề: "${params.topic}".
Mức độ: ${diffLabel}.
Yêu cầu cho từng câu:
- "questionText": Câu hỏi tự luận rõ ràng, có chiều sâu.
- "options": mảng rỗng [].
- "correctOption": chuỗi rỗng "".
- "sampleAnswer": Đáp án gợi ý chi tiết các ý cần đạt.
- "explanation": Tiêu chí chấm điểm và gợi ý ôn tập mở rộng.
Trả về JSON có khóa "questions" là mảng ${params.count} phần tử.`;

  try {
    if (status.activeProvider === 'openai') {
      const openai = getOpenAIClient();
      const completion = await withRetry(() =>
        openai.chat.completions.create({
          model: status.model,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'Bạn là giảng viên đại học thiết kế đề ôn tập chính xác, khoa học bằng tiếng Việt. Luôn trả về JSON đúng cấu trúc yêu cầu.',
            },
            { role: 'user', content: prompt },
          ],
        })
      );
      const parsed = JSON.parse(completion.choices[0]?.message?.content ?? '{"questions":[]}') as {
        questions?: Array<Record<string, unknown>>;
      };
      const items = (parsed.questions ?? [])
        .slice(0, params.count)
        .map((q, idx) => normalizeQuestion(q, idx, params.questionType));
      if (items.length === 0) {
        throw new AIServiceError('Không tạo được câu hỏi từ phản hồi OpenAI.', 502, 'AI_EMPTY_RESPONSE');
      }
      return {
        questions: items,
        provider: 'openai',
        model: status.model,
      };
    }

    const ai = getGeminiClient();
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: status.model,
        contents: prompt,
        config: {
          systemInstruction:
            'Bạn là giảng viên đại học thiết kế bộ câu hỏi ôn tập chính xác, rõ ràng bằng tiếng Việt.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionText: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctOption: { type: Type.STRING },
                    sampleAnswer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{"questions":[]}').trim()) as {
      questions?: Array<Record<string, unknown>>;
    };
    const items = (parsed.questions ?? [])
      .slice(0, params.count)
      .map((q, idx) => normalizeQuestion(q, idx, params.questionType));
    if (items.length === 0) {
      throw new AIServiceError('Không tạo được câu hỏi từ phản hồi Gemini.', 502, 'AI_EMPTY_RESPONSE');
    }

    return {
      questions: items,
      provider: 'gemini',
      model: status.model,
    };
  } catch (err) {
    throw mapUpstreamError(err);
  }
}

function normalizeQuestion(
  raw: Record<string, unknown>,
  idx: number,
  questionType: 'mcq' | 'essay'
): GeneratedQuizQuestion {
  const questionText = String(raw.questionText ?? `Câu hỏi ${idx + 1}`).trim();
  const explanation = String(raw.explanation ?? 'Ôn lại khái niệm cốt lõi của chủ đề này.').trim();
  if (questionType === 'essay') {
    return {
      questionIndex: idx + 1,
      questionText,
      options: [],
      correctOption: '',
      sampleAnswer: String(raw.sampleAnswer ?? '').trim(),
      explanation,
    };
  }

  const letters = ['A', 'B', 'C', 'D'] as const;
  const rawOptions = Array.isArray(raw.options) ? raw.options.map((o) => String(o).trim()) : [];
  const options = letters.map((letter, i) => {
    const rawItem = rawOptions[i] || `Phương án ${letter}`;
    const cleaned = rawItem.replace(/^[A-Da-d][\.\)\:\-]\s*/, '').trim();
    return `${letter}. ${cleaned || `Phương án ${letter}`}`;
  });

  const rawCorrect = String(raw.correctOption ?? 'A').trim().toUpperCase();
  const matchedLetter = rawCorrect.match(/[A-D]/)?.[0] || 'A';
  const correctOption = (['A', 'B', 'C', 'D'].includes(matchedLetter) ? matchedLetter : 'A') as
    | 'A'
    | 'B'
    | 'C'
    | 'D';

  return {
    questionIndex: idx + 1,
    questionText,
    options,
    correctOption,
    sampleAnswer: '',
    explanation,
  };
}
