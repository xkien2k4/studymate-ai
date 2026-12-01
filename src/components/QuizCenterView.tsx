import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Loader2,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiError, formatTimeVi } from '../lib/api';
import type { QuizQuestion, QuizRecord, QuizResult } from '../types';

interface QuizCenterViewProps {
  selectedQuizId: number | null;
  onSelectQuiz: (id: number | null) => void;
  onDataChanged: () => void;
}

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
};

export function QuizCenterView({
  selectedQuizId,
  onSelectQuiz,
  onDataChanged,
}: QuizCenterViewProps) {
  const [quizzes, setQuizzes] = useState<QuizRecord[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<QuizRecord | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [pastResults, setPastResults] = useState<QuizResult[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submittedResult, setSubmittedResult] = useState<QuizResult | null>(null);

  // Generator form
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [questionType, setQuestionType] = useState<'mcq' | 'essay'>('mcq');

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const loadQuizzes = async (selectFirst = false) => {
    try {
      const data = await apiFetch<{ quizzes: QuizRecord[] }>('/api/quizzes');
      setQuizzes(data.quizzes);
      if (selectFirst && data.quizzes.length > 0 && !selectedQuizId) {
        onSelectQuiz(data.quizzes[0].id);
      }
      return data.quizzes;
    } catch {
      return [];
    }
  };

  useEffect(() => {
    void loadQuizzes(true);
  }, []);

  useEffect(() => {
    if (!selectedQuizId) {
      setActiveQuiz(null);
      setQuestions([]);
      setPastResults([]);
      setSubmittedResult(null);
      setAnswers({});
      return;
    }

    apiFetch<{ quiz: QuizRecord; questions: QuizQuestion[]; results: QuizResult[] }>(
      `/api/quizzes/${selectedQuizId}`
    )
      .then((data) => {
        setActiveQuiz(data.quiz);
        setQuestions(data.questions);
        setPastResults(data.results);
        setAnswers({});
        setSubmittedResult(null);
      })
      .catch(() => {});
  }, [selectedQuizId]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (topic.trim().length < 2) {
      setErrorMsg('Vui lòng nhập chủ đề học tập để tạo câu hỏi ôn tập.');
      return;
    }

    setGenerating(true);
    try {
      const data = await apiFetch<{ quiz: QuizRecord; questions: QuizQuestion[] }>(
        '/api/quizzes/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            topic: topic.trim(),
            difficulty,
            questionType,
            count,
          }),
        }
      );
      setActiveQuiz(data.quiz);
      setQuestions(data.questions);
      setPastResults([]);
      setAnswers({});
      setSubmittedResult(null);
      onSelectQuiz(data.quiz.id);
      setTopic('');
      await loadQuizzes();
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tạo bộ câu hỏi.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitAnswers = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeQuiz) return;

    setSubmitting(true);
    setErrorMsg('');
    try {
      const data = await apiFetch<{ result: QuizResult; questions: QuizQuestion[] }>(
        `/api/quizzes/${activeQuiz.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ answers }),
        }
      );
      setSubmittedResult(data.result);
      setPastResults((prev) => [data.result, ...prev]);
      await loadQuizzes();
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Nộp bài thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteQuiz = async (quizId: number) => {
    try {
      await apiFetch(`/api/quizzes/${quizId}`, { method: 'DELETE' });
      const remaining = await loadQuizzes();
      if (selectedQuizId === quizId) {
        onSelectQuiz(remaining.length > 0 ? remaining[0].id : null);
      }
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Xóa bài ôn tập thất bại.');
    }
  };

  const parseOptions = (jsonStr: string): string[] => {
    try {
      const arr = JSON.parse(jsonStr);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  };

  const answeredCount = questions.filter((q) => (answers[String(q.question_index)] || '').trim().length > 0).length;

  return (
    <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Create Quiz + Quiz Library */}
      <div className="lg:col-span-4 space-y-5">
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Tạo câu hỏi ôn tập</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sinh đề trắc nghiệm 4 đáp án hoặc tự luận theo chủ đề và mức độ.
            </p>
          </div>

          <form onSubmit={(e) => void handleGenerate(e)} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Chủ đề ôn tập
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Ví dụ: Thuật toán tìm kiếm trong AI, Chuẩn hóa CSDL..."
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Số lượng câu hỏi
                </label>
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                >
                  <option value={3}>3 câu</option>
                  <option value={5}>5 câu</option>
                  <option value={10}>10 câu</option>
                  <option value={15}>15 câu</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Mức độ
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="easy">Dễ</option>
                  <option value="medium">Trung bình</option>
                  <option value="hard">Khó</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Loại câu hỏi
              </label>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setQuestionType('mcq')}
                  className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-semibold cursor-pointer ${
                    questionType === 'mcq'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Trắc nghiệm (A, B, C, D)
                </button>
                <button
                  type="button"
                  onClick={() => setQuestionType('essay')}
                  className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-semibold cursor-pointer ${
                    questionType === 'essay'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Tự luận
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-xs text-red-700 dark:text-red-300">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={generating}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {generating && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{generating ? 'Đang sinh bộ câu hỏi...' : 'Tạo đề ôn tập'}</span>
            </button>
          </form>
        </section>

        {/* Saved Quizzes */}
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Bộ đề ôn tập đã tạo ({quizzes.length})
          </h3>
          {quizzes.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">Chưa có bộ câu hỏi nào.</p>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {quizzes.map((q) => {
                const active = activeQuiz?.id === q.id;
                return (
                  <div
                    key={q.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border transition-colors ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800'
                        : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectQuiz(q.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{q.topic}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {q.question_count} câu · {DIFFICULTY_LABELS[q.difficulty] || q.difficulty} ·{' '}
                        {q.question_type === 'mcq' ? 'Trắc nghiệm' : 'Tự luận'}
                        {q.latest_score !== null && q.latest_score !== undefined ? ` · Điểm: ${q.latest_score}/10` : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteQuiz(q.id)}
                      title="Xóa đề ôn tập"
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Right: Quiz Runner & Grading */}
      <div className="lg:col-span-8">
        {!activeQuiz ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
            <HelpCircle className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Chọn hoặc tạo bộ câu hỏi ôn tập
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Nhập chủ đề bất kỳ ở bảng bên trái để hệ thống tạo câu hỏi trắc nghiệm 4 đáp án hoặc tự luận kèm lời giải chi tiết.
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{activeQuiz.topic}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  {activeQuiz.question_count} câu · Mức độ {DIFFICULTY_LABELS[activeQuiz.difficulty]} ·{' '}
                  {activeQuiz.question_type === 'mcq' ? 'Trắc nghiệm' : 'Tự luận'} · Nguồn:{' '}
                  {activeQuiz.provider || 'AI'} · {formatTimeVi(activeQuiz.created_at)}
                </p>
              </div>
              {submittedResult && (
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedResult(null);
                    setAnswers({});
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Làm lại bài này</span>
                </button>
              )}
            </div>

            {submittedResult && (
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Kết quả hoàn thành bài ôn tập
                  </p>
                  <p className="text-sm text-slate-800 dark:text-slate-200 tabular-nums">
                    {activeQuiz.question_type === 'mcq'
                      ? `Số câu đúng: ${submittedResult.correct_count}/${submittedResult.total_questions} câu`
                      : `Đã hoàn thành ${submittedResult.correct_count}/${submittedResult.total_questions} câu tự luận`}
                  </p>
                </div>
                {activeQuiz.question_type === 'mcq' && (
                  <div className="text-right">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Điểm số</p>
                    <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                      {submittedResult.score}/10
                    </p>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSubmitAnswers} className="space-y-5">
              {questions.map((q) => {
                const options = parseOptions(q.options_json);
                const userAns = answers[String(q.question_index)] || '';
                const isRevealed = Boolean(submittedResult);
                const isCorrect =
                  activeQuiz.question_type === 'mcq' &&
                  userAns.toUpperCase() === q.correct_option.toUpperCase();

                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                        <span className="text-blue-600 dark:text-blue-400 tabular-nums mr-1.5">
                          Câu {q.question_index}.
                        </span>
                        {q.question_text}
                      </p>
                      {isRevealed && activeQuiz.question_type === 'mcq' && (
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                            isCorrect
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {isCorrect ? (
                            <>
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Đúng</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-4 h-4" />
                              <span>Sai</span>
                            </>
                          )}
                        </span>
                      )}
                    </div>

                    {activeQuiz.question_type === 'mcq' ? (
                      <div className="space-y-2">
                        {options.map((opt, optIdx) => {
                          const letter = ['A', 'B', 'C', 'D'][optIdx] || opt.charAt(0).toUpperCase();
                          const checked = userAns === letter;
                          const isTrueOption = q.correct_option.toUpperCase() === letter;

                          let styleClass =
                            'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400';
                          if (isRevealed) {
                            if (isTrueOption) {
                              styleClass =
                                'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200';
                            } else if (checked && !isTrueOption) {
                              styleClass =
                                'border-red-400 bg-red-50/80 dark:bg-red-950/30 text-red-900 dark:text-red-200';
                            }
                          } else if (checked) {
                            styleClass =
                              'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100';
                          }

                          return (
                            <label
                              key={letter}
                              className={`flex items-start gap-3 p-3 rounded-lg border text-xs cursor-pointer transition-colors ${styleClass}`}
                            >
                              <input
                                type="radio"
                                name={`q-${q.question_index}`}
                                value={letter}
                                checked={checked}
                                disabled={isRevealed}
                                onChange={() =>
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [String(q.question_index)]: letter,
                                  }))
                                }
                                className="mt-0.5 accent-blue-600"
                              />
                              <span className="leading-relaxed">{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <textarea
                        rows={3}
                        disabled={isRevealed}
                        value={userAns}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            [String(q.question_index)]: e.target.value,
                          }))
                        }
                        placeholder="Nhập câu trả lời tự luận của bạn để tự kiểm tra..."
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    )}

                    {isRevealed && (
                      <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                        {activeQuiz.question_type === 'mcq' ? (
                          <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                            Đáp án đúng: {q.correct_option}
                          </p>
                        ) : (
                          q.sample_answer && (
                            <div className="space-y-1">
                              <p className="font-semibold text-blue-700 dark:text-blue-400">Đáp án gợi ý:</p>
                              <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                                {q.sample_answer}
                              </p>
                            </div>
                          )
                        )}
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">Giải thích: </span>
                          {q.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}

              {!submittedResult && questions.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Đã trả lời {answeredCount}/{questions.length} câu
                  </span>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {activeQuiz.question_type === 'mcq' ? 'Nộp bài & Chấm điểm' : 'Hoàn thành & Xem đáp án gợi ý'}
                    </span>
                  </button>
                </div>
              )}
            </form>

            {pastResults.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Lịch sử các lần làm đề này
                </h3>
                <div className="space-y-1.5">
                  {pastResults.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 tabular-nums"
                    >
                      <span className="text-slate-600 dark:text-slate-400">{formatTimeVi(r.completed_at)}</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {r.correct_count}/{r.total_questions} câu · Điểm {r.score}/10
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
