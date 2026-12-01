import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  LogOut,
  Menu,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { apiFetch, ApiError, formatTimeVi, setAuthToken } from './lib/api';
import type {
  DashboardStats,
  NotificationItem,
  StudyHistoryItem,
  StudyMode,
  UserProfile,
  ViewId,
} from './types';
import { AuthScreen } from './components/AuthScreen';
import { AvatarBadge } from './components/AvatarBadge';
import { ChatWorkspace } from './components/ChatWorkspace';
import { DashboardView } from './components/DashboardView';
import { DocumentSummarizerView } from './components/DocumentSummarizerView';
import { HistoryView } from './components/HistoryView';
import { QuizCenterView } from './components/QuizCenterView';
import { SettingsView } from './components/SettingsView';
import { SystemLogo } from './components/SystemLogo';

const NAV_ITEMS: Array<{ id: ViewId; label: string }> = [
  { id: 'dashboard', label: 'Trang chủ' },
  { id: 'chat', label: 'Trợ lý AI' },
  { id: 'homework', label: 'Giải bài tập' },
  { id: 'coding', label: 'Hỗ trợ lập trình' },
  { id: 'documents', label: 'Tóm tắt tài liệu' },
  { id: 'quiz', label: 'Tạo câu hỏi ôn tập' },
  { id: 'language', label: 'Học ngoại ngữ' },
  { id: 'history', label: 'Lịch sử trò chuyện' },
  { id: 'settings', label: 'Cài đặt' },
];

const VIEW_TITLES: Record<ViewId, string> = {
  dashboard: 'Bảng điều khiển học tập',
  chat: 'Trợ lý AI học tập',
  homework: 'Giải bài tập từng bước',
  coding: 'Hỗ trợ lập trình CNTT',
  documents: 'Tóm tắt tài liệu học tập',
  quiz: 'Tạo câu hỏi ôn tập',
  language: 'Hỗ trợ học ngoại ngữ',
  history: 'Lịch sử học tập & Trò chuyện',
  settings: 'Cài đặt tài khoản',
};

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [activeView, setActiveView] = useState<ViewId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const [selectedConversationId, setSelectedConversationId] = useState<number | null>(null);
  const [selectedDocumentId, setSelectedDocumentId] = useState<number | null>(null);
  const [selectedQuizId, setSelectedQuizId] = useState<number | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<{ text: string; mode: StudyMode } | null>(null);

  const notifRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setStats(null);
    setNotifications([]);
    setSelectedConversationId(null);
    setSelectedDocumentId(null);
    setSelectedQuizId(null);
    setAccountMenuOpen(false);
  };

  const refreshDashboardAndNotifications = async () => {
    if (!user) return;
    setLoadingStats(true);
    try {
      const [statsRes, notifRes] = await Promise.all([
        apiFetch<DashboardStats>('/api/dashboard/stats'),
        apiFetch<{ notifications: NotificationItem[] }>('/api/user/notifications'),
      ]);
      setStats(statsRes);
      setNotifications(notifRes.notifications);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
      }
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    if (user) {
      void refreshDashboardAndNotifications();
    }
  }, [user?.id]);

  const handleAuthenticated = (token: string, loggedInUser: UserProfile) => {
    setAuthToken(token);
    setUser(loggedInUser);
    setTheme(loggedInUser.theme_preference === 'dark' ? 'dark' : 'light');
    setActiveView('dashboard');
    setSelectedConversationId(null);
    setSelectedDocumentId(null);
    setSelectedQuizId(null);
  };

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      apiFetch<{ user: UserProfile }>('/api/user/profile', {
        method: 'PUT',
        body: JSON.stringify({ themePreference: next }),
      })
        .then((res) => setUser(res.user))
        .catch(() => {});
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiFetch('/api/user/notifications/read-all', { method: 'PUT' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch {
      // ignore
    }
  };

  const handleNavigate = (view: ViewId) => {
    if (view !== activeView) {
      setSelectedConversationId(null);
    }
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const handleQuickAsk = (prompt: string, mode: StudyMode = 'chat') => {
    setSelectedConversationId(null);
    setPendingPrompt({ text: prompt, mode });
    if (mode === 'homework' || mode === 'coding' || mode === 'language') {
      setActiveView(mode);
    } else {
      setActiveView('chat');
    }
  };

  const handleOpenConversation = (convId: number, mode: StudyMode) => {
    setSelectedConversationId(convId);
    if (mode === 'homework' || mode === 'coding' || mode === 'language') {
      setActiveView(mode);
    } else {
      setActiveView('chat');
    }
  };

  const handleOpenHistoryItem = (item: StudyHistoryItem) => {
    if (!item.reference_id) return;
    if (item.module_type === 'document') {
      setSelectedDocumentId(item.reference_id);
      setActiveView('documents');
    } else if (item.module_type === 'quiz') {
      setSelectedQuizId(item.reference_id);
      setActiveView('quiz');
    } else {
      handleOpenConversation(item.reference_id, item.module_type as StudyMode);
    }
  };

  if (!user) {
    return (
      <AuthScreen
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const unreadCount = notifications.filter((n) => n.is_read === 0).length;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SystemLogo size="md" />
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              StudyMate AI
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Đóng menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Main Layout */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="w-4.5 h-4.5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {VIEW_TITLES[activeView]}
              </h1>
            </div>
          </div>

          {/* Top Right Controls: Theme, Notifications, Account */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              title={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Chuyển đổi giao diện sáng tối"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Thông báo học tập"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">Thông báo</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllRead()}
                        className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Đánh dấu đã đọc
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">Không có thông báo nào.</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3.5 space-y-1 ${
                            n.is_read === 0 ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</p>
                            <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                              {formatTimeVi(n.created_at)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Account Menu */}
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <AvatarBadge name={user.full_name} avatarUrl={user.avatar_url} size="sm" />
                <div className="hidden sm:block text-left max-w-[140px]">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {user.full_name}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {user.student_id || user.major}
                  </p>
                </div>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg z-50 overflow-hidden">
                  <div className="p-3.5 border-b border-slate-200 dark:border-slate-800">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{user.full_name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        handleNavigate('settings');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Cài đặt tài khoản & Hồ sơ
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      Đăng xuất
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 overflow-x-hidden">
          {activeView === 'dashboard' && (
            <DashboardView
              user={user}
              stats={stats}
              loading={loadingStats}
              onNavigate={handleNavigate}
              onQuickAsk={handleQuickAsk}
              onOpenConversation={handleOpenConversation}
            />
          )}

          {(activeView === 'chat' ||
            activeView === 'homework' ||
            activeView === 'coding' ||
            activeView === 'language') && (
            <ChatWorkspace
              mode={activeView}
              selectedConversationId={selectedConversationId}
              onSelectConversation={setSelectedConversationId}
              pendingPrompt={pendingPrompt}
              onConsumePendingPrompt={() => setPendingPrompt(null)}
              onDataChanged={() => void refreshDashboardAndNotifications()}
            />
          )}

          {activeView === 'documents' && (
            <DocumentSummarizerView
              selectedDocumentId={selectedDocumentId}
              onSelectDocument={setSelectedDocumentId}
              onDataChanged={() => void refreshDashboardAndNotifications()}
            />
          )}

          {activeView === 'quiz' && (
            <QuizCenterView
              selectedQuizId={selectedQuizId}
              onSelectQuiz={setSelectedQuizId}
              onDataChanged={() => void refreshDashboardAndNotifications()}
            />
          )}

          {activeView === 'history' && (
            <HistoryView
              onOpenHistoryItem={handleOpenHistoryItem}
              onDataChanged={() => void refreshDashboardAndNotifications()}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              user={user}
              onUserUpdated={(updated) => setUser(updated)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
