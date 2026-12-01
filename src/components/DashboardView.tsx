import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Code2,
  FileText,
  HelpCircle,
  Languages,
  MessageSquare,
  Send,
} from 'lucide-react';
import { formatTimeVi } from '../lib/api';
import type { DashboardStats, StudyMode, UserProfile, ViewId } from '../types';

interface DashboardViewProps {
  user: UserProfile;
  stats: DashboardStats | null;
  loading: boolean;
  onNavigate: (view: ViewId) => void;
  onQuickAsk: (prompt: string, mode?: StudyMode) => void;
  onOpenConversation: (convId: number, mode: StudyMode) => void;
}

const MODE_LABELS: Record<string, string> = {
  chat: 'Trợ lý AI',
  homework: 'Giải bài tập',
  coding: 'Hỗ trợ lập trình',
  document: 'Tóm tắt tài liệu',
  quiz: 'Ôn tập trắc nghiệm',
  language: 'Học ngoại ngữ',
  study_plan: 'Kế hoạch học tập',
};

const QUICK_FEATURES: Array<{
  id: ViewId;
  title: string;
  desc: string;
  icon: typeof MessageSquare;
}> = [
  {
    id: 'chat',
    title: 'Hỏi đáp trợ giảng AI',
    desc: 'Giải thích khái niệm, chia nhỏ từng bước và nêu ví dụ dễ hiểu.',
    icon: MessageSquare,
  },
  {
    id: 'homework',
    title: 'Giải bài tập chi tiết',
    desc: 'Phân tích đề, nêu định lý liên quan và giải thích phương pháp.',
    icon: BookOpen,
  },
  {
    id: 'coding',
    title: 'Hỗ trợ lập trình CNTT',
    desc: 'Viết code, sửa lỗi và phân tích thuật toán với Python, C++, Java...',
    icon: Code2,
  },
  {
    id: 'documents',
    title: 'Tóm tắt tài liệu học',
    desc: 'Đọc PDF, DOCX, TXT để trích xuất định nghĩa và ghi chú ôn thi.',
    icon: FileText,
  },
  {
    id: 'quiz',
    title: 'Tạo câu hỏi ôn tập',
    desc: 'Sinh bộ trắc nghiệm 4 phương án hoặc tự luận kèm chấm điểm.',
    icon: HelpCircle,
  },
  {
    id: 'language',
    title: 'Học ngoại ngữ & Dịch thuật',
    desc: 'Dịch Anh ↔ Việt, phân tích ngữ pháp và sửa lỗi câu văn học thuật.',
    icon: Languages,
  },
];

const STUDY_SUGGESTIONS = [
  {
    label: 'Giải thích thuật toán Dijkstra và khi nào không dùng được',
    mode: 'chat' as StudyMode,
  },
  {
    label: 'Lập kế hoạch ôn thi môn Cấu trúc dữ liệu & Giải thuật trong 2 tuần',
    mode: 'study_plan' as StudyMode,
  },
  {
    label: 'Phân biệt Normalization 1NF, 2NF, 3NF trong Cơ sở dữ liệu kèm ví dụ',
    mode: 'chat' as StudyMode,
  },
  {
    label: 'Viết chương trình Python cài đặt thuật toán sắp xếp nhanh QuickSort',
    mode: 'coding' as StudyMode,
  },
];

export function DashboardView({
  user,
  stats,
  loading,
  onNavigate,
  onQuickAsk,
  onOpenConversation,
}: DashboardViewProps) {
  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickMode, setQuickMode] = useState<StudyMode>('chat');

  const handleSubmitQuick = (e: FormEvent) => {
    e.preventDefault();
    const text = quickPrompt.trim();
    if (!text) return;
    onQuickAsk(text, quickMode);
    setQuickPrompt('');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Greeting & Quick Ask Hero */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              {user.major} · {user.university || 'Sinh viên đại học'}
              {user.student_id ? ` · MSSV ${user.student_id}` : ''}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Xin chào, {user.full_name}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Đặt câu hỏi ngay bên dưới hoặc chọn một công cụ học tập để bắt đầu phiên ôn luyện mới.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onQuickAsk(
                'Hãy giúp tôi xây dựng kế hoạch học tập và ôn thi hiệu quả cho học kỳ này theo từng tuần.',
                'study_plan'
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/70 text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarDays className="w-4 h-4" />
            <span>Lập kế hoạch học tập</span>
          </button>
        </div>

        <form onSubmit={handleSubmitQuick} className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'chat', label: 'Hỏi kiến thức' },
                { id: 'homework', label: 'Giải bài tập' },
                { id: 'coding', label: 'Lập trình' },
                { id: 'study_plan', label: 'Kế hoạch học tập' },
                { id: 'language', label: 'Ngoại ngữ' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setQuickMode(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  quickMode === opt.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Ví dụ: Giải thích cách hoạt động của cây nhị phân tìm kiếm (BST) kèm ví dụ..."
              className="flex-1 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={!quickPrompt.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Hỏi StudyMate AI</span>
            </button>
          </div>
        </form>
      </section>

      {/* Real Database Statistics */}
      <section aria-label="Thống kê học tập thực tế">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tổng cuộc hội thoại</p>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {loading ? '—' : stats?.totalConversations ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats?.totalMessages ?? 0} tin nhắn đã lưu
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tài liệu đã xử lý</p>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {loading ? '—' : stats?.totalDocuments ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">PDF, DOCX và TXT</p>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Bài ôn tập đã tạo</p>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {loading ? '—' : stats?.totalQuizzes ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats?.quizAttempts ?? 0} lượt làm bài
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Điểm ôn tập trung bình</p>
            <p className="mt-2 text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
              {loading
                ? '—'
                : stats?.averageQuizScore !== null && stats?.averageQuizScore !== undefined
                  ? `${stats.averageQuizScore}/10`
                  : 'Chưa có'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Tính trên kết quả đã nộp</p>
          </div>
        </div>
      </section>

      {/* Core Learning Modules */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Chức năng học tập nổi bật</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {QUICK_FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="text-left p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
                </div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{item.title}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Conversations & Study Suggestions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Các cuộc hội thoại gần đây</h3>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Xem toàn bộ lịch sử
            </button>
          </div>

          {!stats || stats.recentConversations.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Bạn chưa có cuộc hội thoại nào. Hãy đặt câu hỏi đầu tiên ở khung phía trên.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.recentConversations.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onOpenConversation(conv.id, conv.mode)}
                  className="w-full py-3 flex items-start justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{conv.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {MODE_LABELS[conv.mode] || conv.mode} · {formatTimeVi(conv.updated_at)}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Gợi ý học tập cho sinh viên</h3>
          <div className="space-y-2.5">
            {STUDY_SUGGESTIONS.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onQuickAsk(item.label, item.mode)}
                className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/70 dark:bg-slate-950/60 transition-colors cursor-pointer"
              >
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-snug">{item.label}</p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {MODE_LABELS[item.mode]} · Nhấn để hỏi ngay
                </p>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
