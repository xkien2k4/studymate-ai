import { useEffect, useState } from 'react';
import { ArrowUpRight, History, Loader2, Search, Trash2 } from 'lucide-react';
import { apiFetch, ApiError, formatTimeVi } from '../lib/api';
import type { StudyHistoryItem, StudyMode } from '../types';

interface HistoryViewProps {
  onOpenHistoryItem: (item: StudyHistoryItem) => void;
  onDataChanged: () => void;
}

const MODULE_LABELS: Record<string, string> = {
  all: 'Tất cả',
  chat: 'Trợ lý AI',
  homework: 'Giải bài tập',
  coding: 'Lập trình',
  document: 'Tóm tắt tài liệu',
  quiz: 'Câu hỏi ôn tập',
  language: 'Học ngoại ngữ',
  study_plan: 'Kế hoạch học tập',
};

export function HistoryView({ onOpenHistoryItem, onDataChanged }: HistoryViewProps) {
  const [items, setItems] = useState<StudyHistoryItem[]>([]);
  const [moduleFilter, setModuleFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const loadHistory = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (moduleFilter !== 'all') params.set('module', moduleFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const data = await apiFetch<{ history: StudyHistoryItem[] }>(`/api/history?${params.toString()}`);
      setItems(data.history);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tải lịch sử học tập.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadHistory();
    }, 180);
    return () => clearTimeout(timer);
  }, [moduleFilter, searchQuery]);

  const handleDelete = async (item: StudyHistoryItem) => {
    try {
      if (
        item.reference_id &&
        (['chat', 'homework', 'coding', 'language', 'study_plan'] as StudyMode[]).includes(
          item.module_type as StudyMode
        )
      ) {
        await apiFetch(`/api/chat/conversations/${item.reference_id}`, { method: 'DELETE' });
      } else if (item.reference_id && item.module_type === 'document') {
        await apiFetch(`/api/documents/${item.reference_id}`, { method: 'DELETE' });
      } else if (item.reference_id && item.module_type === 'quiz') {
        await apiFetch(`/api/quizzes/${item.reference_id}`, { method: 'DELETE' });
      } else {
        await apiFetch(`/api/history/${item.id}`, { method: 'DELETE' });
      }
      await loadHistory();
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Xóa mục lịch sử thất bại.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Lịch sử học tập & Trò chuyện</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tìm kiếm, xem lại, tiếp tục hội thoại cũ hoặc xóa các phiên học tập của riêng tài khoản bạn.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo chủ đề hoặc nội dung..."
              className="w-full pl-9 pr-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {Object.entries(MODULE_LABELS).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setModuleFilter(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                moduleFilter === key
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {loading ? (
          <div className="py-14 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Đang tải lịch sử học tập...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="py-14 text-center space-y-2 px-6">
            <History className="w-9 h-9 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Không tìm thấy dữ liệu lịch sử phù hợp
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hãy thử đổi từ khóa tìm kiếm hoặc bắt đầu một phiên hỏi đáp, tóm tắt tài liệu hoặc làm đề ôn tập mới.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      {MODULE_LABELS[item.module_type] || item.module_type}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatTimeVi(item.created_at)}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {item.title}
                  </h3>
                  {item.summary && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">{item.summary}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.reference_id && (
                    <button
                      type="button"
                      onClick={() => onOpenHistoryItem(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <span>Mở lại</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    title="Xóa mục này"
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
