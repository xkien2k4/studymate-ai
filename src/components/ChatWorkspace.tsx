import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { apiFetch, ApiError, formatTimeVi } from '../lib/api';
import type { Conversation, Message, StudyMode } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatWorkspaceProps {
  mode: StudyMode;
  selectedConversationId: number | null;
  onSelectConversation: (id: number | null) => void;
  pendingPrompt?: { text: string; mode: StudyMode } | null;
  onConsumePendingPrompt?: () => void;
  onDataChanged: () => void;
}

const MODE_CONFIG: Record<
  StudyMode,
  {
    heading: string;
    subtitle: string;
    placeholder: string;
    samples: string[];
  }
> = {
  chat: {
    heading: 'Trợ lý AI học tập',
    subtitle: 'Trợ giảng đại học giải thích từng bước, kèm ví dụ minh họa để bạn hiểu bản chất.',
    placeholder: 'Nhập câu hỏi kiến thức bằng tiếng Việt hoặc tiếng Anh...',
    samples: [
      'Giải thích cơ chế hoạt động của mạng nơ-ron nhân tạo (Neural Network) cho người mới bắt đầu.',
      'Sự khác nhau giữa tiến trình (Process) và luồng (Thread) trong Hệ điều hành là gì?',
      'Lập kế hoạch ôn tập môn Nhập môn Trí tuệ nhân tạo trong 10 ngày.',
    ],
  },
  homework: {
    heading: 'Giải bài tập từng bước',
    subtitle: 'Phân tích đề bài, xác định định lý liên quan, chọn phương pháp và trình bày lời giải chi tiết.',
    placeholder: 'Dán đề bài tập lý thuyết, toán học hoặc bài tập chuyên ngành CNTT...',
    samples: [
      'Cho đồ thị có hướng có trọng số không âm. Hãy trình bày từng bước chạy thuật toán Dijkstra từ đỉnh A.',
      'Cho quan hệ R(A, B, C, D, E) với tập phụ thuộc hàm F = {A -> B, BC -> D, D -> E}. Tìm tất cả các khóa của R.',
    ],
  },
  coding: {
    heading: 'Hỗ trợ lập trình CNTT',
    subtitle: 'Giải thích mã nguồn, viết chương trình, phát hiện lỗi, tối ưu và phân tích thuật toán.',
    placeholder: 'Mô tả yêu cầu lập trình hoặc câu hỏi về đoạn mã bạn đang gặp lỗi...',
    samples: [
      'Viết chương trình Python kiểm tra số nguyên tố và tối ưu độ phức tạp xuống O(sqrt(n)).',
      'Tìm và sửa lỗi trong đoạn code C++ tìm kiếm nhị phân bị lặp vô hạn.',
    ],
  },
  language: {
    heading: 'Học ngoại ngữ & Tiếng Anh chuyên ngành',
    subtitle: 'Dịch Anh ↔ Việt, phân tích ngữ pháp, từ vựng, sửa lỗi câu văn và luyện hội thoại.',
    placeholder: 'Nhập câu/đoạn văn cần dịch, sửa lỗi hoặc chủ đề muốn luyện hội thoại...',
    samples: [
      'Sửa lỗi ngữ pháp và viết lại tự nhiên hơn: "Artificial intelligence are helping student learning more faster."',
      'Giải thích cấu trúc câu điều kiện loại 3 kèm 3 ví dụ trong bối cảnh công nghệ thông tin.',
    ],
  },
  study_plan: {
    heading: 'Xây dựng kế hoạch học tập',
    subtitle: 'Thiết kế lộ trình học tập theo tuần/ngày, mục tiêu đầu ra và phương pháp ôn luyện.',
    placeholder: 'Nhập môn học, thời gian còn lại trước kỳ thi và mục tiêu điểm số của bạn...',
    samples: [
      'Xây dựng kế hoạch học React + TypeScript trong 3 tuần cho sinh viên năm 3.',
    ],
  },
};

const CODING_LANGUAGES = ['Python', 'Java', 'C/C++', 'JavaScript', 'PHP', 'SQL', 'HTML/CSS'];
const CODING_ACTIONS = [
  'Giải thích mã nguồn',
  'Viết chương trình',
  'Phát hiện & sửa lỗi',
  'Tối ưu mã nguồn',
  'Giải thích thuật toán',
  'Tạo ví dụ minh họa',
];

const HOMEWORK_SUBJECTS = [
  'Cấu trúc dữ liệu & Giải thuật',
  'Nhập môn Trí tuệ nhân tạo',
  'Cơ sở dữ liệu',
  'Toán rời rác',
  'Giải tích & Đại số tuyến tính',
  'Mạng máy tính',
  'Hệ điều hành',
  'Môn học khác',
];

const LANGUAGE_TASKS = [
  'Dịch Anh ↔ Việt',
  'Giải thích ngữ pháp',
  'Phân tích từ vựng & Collocations',
  'Tạo ví dụ sử dụng từ',
  'Luyện hội thoại tiếng Anh',
  'Sửa lỗi câu văn',
];

export function ChatWorkspace({
  mode,
  selectedConversationId,
  onSelectConversation,
  pendingPrompt,
  onConsumePendingPrompt,
  onDataChanged,
}: ChatWorkspaceProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const [inputText, setInputText] = useState('');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [showCodeEditor, setShowCodeEditor] = useState(mode === 'coding');

  // Mode-specific parameters
  const [activeSubMode, setActiveSubMode] = useState<StudyMode>(mode);
  const [codingLang, setCodingLang] = useState('Python');
  const [codingAction, setCodingAction] = useState('Viết chương trình');
  const [homeworkSubject, setHomeworkSubject] = useState(HOMEWORK_SUBJECTS[0]);
  const [homeworkStepMode, setHomeworkStepMode] = useState<'full' | 'hint'>('full');
  const [languageTask, setLanguageTask] = useState(LANGUAGE_TASKS[0]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActiveSubMode(mode);
    setShowCodeEditor(mode === 'coding');
    setErrorMsg('');
    setInputText('');
    setCodeSnippet('');
  }, [mode]);

  const loadConversations = async () => {
    setLoadingList(true);
    try {
      const filterMode = mode === 'chat' ? 'all' : mode;
      const data = await apiFetch<{ conversations: Conversation[] }>(
        `/api/chat/conversations?mode=${encodeURIComponent(filterMode)}`
      );
      setConversations(data.conversations);
    } catch {
      // Main viewport displays active error states
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void loadConversations();
  }, [mode]);

  useEffect(() => {
    if (!selectedConversationId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setLoadingMessages(true);
    setErrorMsg('');
    apiFetch<{ conversation: Conversation; messages: Message[] }>(
      `/api/chat/conversations/${selectedConversationId}`
    )
      .then((data) => {
        if (!cancelled) {
          setMessages(data.messages);
          setActiveSubMode(data.conversation.mode);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tải lịch sử hội thoại.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedConversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const buildExtraContext = (effectiveMode: StudyMode): Record<string, string> => {
    if (effectiveMode === 'coding') {
      return { language: codingLang, action: codingAction };
    }
    if (effectiveMode === 'homework') {
      return { subject: homeworkSubject, stepMode: homeworkStepMode };
    }
    if (effectiveMode === 'language') {
      return { task: languageTask };
    }
    return {};
  };

  const submitMessage = async (rawText: string, effectiveMode: StudyMode, forceNewConv = false) => {
    const trimmed = rawText.trim();
    const code = codeSnippet.trim();
    if (!trimmed && !code) {
      setErrorMsg('Vui lòng nhập nội dung câu hỏi hoặc đoạn mã nguồn trước khi gửi.');
      return;
    }

    const composedPrompt =
      effectiveMode === 'coding' && code
        ? `[Ngôn ngữ: ${codingLang} | Yêu cầu: ${codingAction}]\n${trimmed || 'Hãy xử lý đoạn mã nguồn dưới đây:'}\n\n\`\`\`${codingLang.toLowerCase()}\n${code}\n\`\`\``
        : effectiveMode === 'homework'
          ? `[Môn: ${homeworkSubject}]\n${trimmed}`
          : effectiveMode === 'language'
            ? `[Chế độ: ${languageTask}]\n${trimmed}`
            : trimmed;

    setErrorMsg('');
    setSending(true);
    const targetId = forceNewConv || !selectedConversationId ? 'new' : String(selectedConversationId);

    try {
      const data = await apiFetch<{
        conversationId: number;
        userMessage: Message;
        assistantMessage: Message;
      }>(`/api/chat/conversations/${targetId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content: composedPrompt,
          mode: effectiveMode,
          extraContext: buildExtraContext(effectiveMode),
        }),
      });

      if (targetId === 'new') {
        onSelectConversation(data.conversationId);
        setMessages([data.userMessage, data.assistantMessage]);
      } else {
        setMessages((prev) => [...prev, data.userMessage, data.assistantMessage]);
      }

      setInputText('');
      if (effectiveMode === 'coding') {
        setCodeSnippet('');
      }
      await loadConversations();
      onDataChanged();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể nhận phản hồi từ AI.';
      setErrorMsg(msg);
      if (targetId !== 'new' && selectedConversationId) {
        apiFetch<{ messages: Message[] }>(`/api/chat/conversations/${selectedConversationId}`)
          .then((res) => setMessages(res.messages))
          .catch(() => {});
      }
    } finally {
      setSending(false);
    }
  };

  // Handle quick prompt forwarded from Dashboard
  useEffect(() => {
    if (pendingPrompt && pendingPrompt.text.trim()) {
      const promptToSend = pendingPrompt.text;
      const promptMode = pendingPrompt.mode;
      onConsumePendingPrompt?.();
      setActiveSubMode(promptMode);
      void submitMessage(promptToSend, promptMode, true);
    }
  }, [pendingPrompt]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitMessage(inputText, activeSubMode);
  };

  const handleRetry = async () => {
    if (!selectedConversationId) return;
    setErrorMsg('');
    setSending(true);
    try {
      const data = await apiFetch<{ assistantMessage: Message }>(
        `/api/chat/conversations/${selectedConversationId}/retry`,
        {
          method: 'POST',
          body: JSON.stringify({
            extraContext: buildExtraContext(activeSubMode),
          }),
        }
      );
      setMessages((prev) => [...prev, data.assistantMessage]);
      await loadConversations();
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Gửi lại yêu cầu thất bại.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteConversation = async (convId: number) => {
    try {
      await apiFetch(`/api/chat/conversations/${convId}`, { method: 'DELETE' });
      if (selectedConversationId === convId) {
        onSelectConversation(null);
        setMessages([]);
      }
      await loadConversations();
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Xóa cuộc hội thoại thất bại.');
    }
  };

  const handleCopyMessage = async (msg: Message) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const cfg = MODE_CONFIG[activeSubMode] || MODE_CONFIG.chat;
  const lastMsgIsUser = messages.length > 0 && messages[messages.length - 1].role === 'user';

  return (
    <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-8.5rem)] min-h-[580px]">
      {/* Left Conversation History Panel */}
      <aside className="lg:col-span-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Hội thoại đã lưu</span>
          <button
            type="button"
            onClick={() => {
              onSelectConversation(null);
              setMessages([]);
              setErrorMsg('');
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Tạo mới</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingList ? (
            <div className="py-8 text-center text-xs text-slate-400">Đang tải danh sách...</div>
          ) : conversations.length === 0 ? (
            <div className="py-8 px-3 text-center text-xs text-slate-500 dark:text-slate-400">
              Chưa có cuộc hội thoại nào trong mục này.
            </div>
          ) : (
            conversations.map((conv) => {
              const active = conv.id === selectedConversationId;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-start justify-between gap-2 p-2.5 rounded-lg transition-colors ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/80'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <p
                      className={`text-xs font-semibold truncate ${
                        active ? 'text-blue-700 dark:text-blue-300' : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {conv.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatTimeVi(conv.updated_at)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteConversation(conv.id)}
                    title="Xóa cuộc hội thoại"
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Chat Viewport */}
      <section className="lg:col-span-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
        {/* Workspace Toolbar */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{cfg.heading}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{cfg.subtitle}</p>
          </div>

          {mode === 'chat' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveSubMode('chat')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeSubMode === 'chat'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Trợ giảng AI
              </button>
              <button
                type="button"
                onClick={() => setActiveSubMode('study_plan')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeSubMode === 'study_plan'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Kế hoạch học tập
              </button>
            </div>
          )}

          {mode === 'homework' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={homeworkSubject}
                onChange={(e) => setHomeworkSubject(e.target.value)}
                aria-label="Chọn môn học"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
              >
                {HOMEWORK_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setHomeworkStepMode('full')}
                  className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                    homeworkStepMode === 'full'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Giải chi tiết
                </button>
                <button
                  type="button"
                  onClick={() => setHomeworkStepMode('hint')}
                  className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                    homeworkStepMode === 'hint'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Chỉ gợi ý bước
                </button>
              </div>
            </div>
          )}

          {mode === 'coding' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={codingLang}
                onChange={(e) => setCodingLang(e.target.value)}
                aria-label="Ngôn ngữ lập trình"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
              >
                {CODING_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <select
                value={codingAction}
                onChange={(e) => setCodingAction(e.target.value)}
                aria-label="Chức năng lập trình"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
              >
                {CODING_ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowCodeEditor((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{showCodeEditor ? 'Ẩn khung code' : 'Dán mã nguồn'}</span>
              </button>
            </div>
          )}

          {mode === 'language' && (
            <select
              value={languageTask}
              onChange={(e) => setLanguageTask(e.target.value)}
              aria-label="Chế độ học ngoại ngữ"
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
            >
              {LANGUAGE_TASKS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Messages Thread */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loadingMessages ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang tải nội dung hội thoại...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 max-w-2xl mx-auto space-y-5">
              <div className="space-y-1.5 text-center">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Bắt đầu phiên học tập mới</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Chọn một gợi ý mẫu bên dưới hoặc nhập yêu cầu của bạn vào khung soạn thảo.
                </p>
              </div>
              <div className="space-y-2">
                {cfg.samples.map((sample, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setInputText(sample)}
                    className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/70 dark:bg-slate-950/60 text-xs text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant = !isUser && idx === messages.length - 1;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 ${
                      isUser
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-1.5 text-[11px]">
                      <span
                        className={
                          isUser
                            ? 'text-blue-100 font-semibold'
                            : 'text-slate-500 dark:text-slate-400 font-semibold'
                        }
                      >
                        {isUser ? 'Sinh viên' : `StudyMate AI · ${msg.model || msg.provider || 'AI'}`}
                      </span>
                      <span className={`tabular-nums ${isUser ? 'text-blue-100' : 'text-slate-400'}`}>
                        {formatTimeVi(msg.created_at)}
                      </span>
                    </div>

                    {isUser ? (
                      <div className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                    ) : (
                      <MarkdownRenderer content={msg.content} />
                    )}

                    {!isUser && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(msg)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === msg.id ? 'Đã sao chép' : 'Sao chép câu trả lời'}</span>
                        </button>

                        {isLastAssistant && (
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => void handleRetry()}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Gửi lại yêu cầu</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-start">
              <div className="rounded-2xl px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 inline-flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span>StudyMate AI đang phân tích và tổng hợp câu trả lời...</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 space-y-2.5">
              <div className="flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">Kết nối AI gặp sự cố</p>
                  <p>{errorMsg}</p>
                </div>
              </div>
              {selectedConversationId && (lastMsgIsUser || messages.length > 0) && (
                <div className="pl-6">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleRetry()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Gửi lại yêu cầu</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 space-y-2.5"
        >
          {mode === 'coding' && showCodeEditor && (
            <textarea
              value={codeSnippet}
              onChange={(e) => setCodeSnippet(e.target.value)}
              rows={4}
              placeholder={`Dán đoạn mã ${codingLang} của bạn tại đây (tùy chọn)...`}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-900 text-slate-100 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void submitMessage(inputText, activeSubMode);
                }
              }}
              rows={2}
              placeholder={cfg.placeholder}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Gửi</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
