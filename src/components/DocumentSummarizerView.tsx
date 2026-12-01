import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  BookMarked,
  Check,
  Copy,
  FileText,
  FileUp,
  Loader2,
  Trash2,
} from 'lucide-react';
import { apiFetch, ApiError, formatFileSize, formatTimeVi } from '../lib/api';
import type { DocumentRecord } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface DocumentSummarizerViewProps {
  selectedDocumentId: number | null;
  onSelectDocument: (id: number | null) => void;
  onDataChanged: () => void;
}

export function DocumentSummarizerView({
  selectedDocumentId,
  onSelectDocument,
  onDataChanged,
}: DocumentSummarizerViewProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [activeDoc, setActiveDoc] = useState<DocumentRecord | null>(null);
  const [inputTab, setInputTab] = useState<'file' | 'paste'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteContent, setPasteContent] = useState('');

  const [loadingList, setLoadingList] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const loadDocuments = async (selectFirst = false) => {
    setLoadingList(true);
    try {
      const data = await apiFetch<{ documents: DocumentRecord[] }>('/api/documents');
      setDocuments(data.documents);
      if (selectFirst && data.documents.length > 0 && !selectedDocumentId) {
        onSelectDocument(data.documents[0].id);
      }
      return data.documents;
    } catch {
      return [];
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void loadDocuments(true);
  }, []);

  useEffect(() => {
    if (!selectedDocumentId) {
      setActiveDoc(null);
      return;
    }
    apiFetch<{ document: DocumentRecord }>(`/api/documents/${selectedDocumentId}`)
      .then((res) => {
        setActiveDoc(res.document);
        setShowRawText(false);
      })
      .catch(() => {});
  }, [selectedDocumentId]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'docx', 'txt'].includes(ext)) {
      setErrorMsg('Định dạng tệp không hợp lệ. Vui lòng chọn tệp .PDF, .DOCX hoặc .TXT.');
      setSelectedFile(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Dung lượng tệp vượt quá giới hạn 10MB.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const formData = new FormData();
    if (inputTab === 'file') {
      if (!selectedFile) {
        setErrorMsg('Vui lòng chọn một tệp PDF, DOCX hoặc TXT để tải lên.');
        return;
      }
      formData.append('file', selectedFile);
    } else {
      if (pasteContent.trim().length < 30) {
        setErrorMsg('Vui lòng dán nội dung tài liệu tối thiểu 30 ký tự để tóm tắt.');
        return;
      }
      formData.append('title', pasteTitle.trim() || 'Ghi_chu_hoc_tap.txt');
      formData.append('rawText', pasteContent.trim());
    }

    setProcessing(true);
    try {
      const data = await apiFetch<{ document: DocumentRecord }>('/api/documents/summarize', {
        method: 'POST',
        body: formData,
      });
      setActiveDoc(data.document);
      onSelectDocument(data.document.id);
      setSelectedFile(null);
      setPasteTitle('');
      setPasteContent('');
      await loadDocuments();
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Không thể tóm tắt tài liệu.');
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteDoc = async (docId: number) => {
    try {
      await apiFetch(`/api/documents/${docId}`, { method: 'DELETE' });
      const remaining = await loadDocuments();
      if (selectedDocumentId === docId) {
        const nextId = remaining.length > 0 ? remaining[0].id : null;
        onSelectDocument(nextId);
        if (!nextId) setActiveDoc(null);
      }
      onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Xóa tài liệu thất bại.');
    }
  };

  const parseConcepts = (jsonStr: string): Array<{ term: string; definition: string }> => {
    try {
      const parsed = JSON.parse(jsonStr);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const handleCopySummary = async () => {
    if (!activeDoc) return;
    const text = `${activeDoc.file_name}\n\n${activeDoc.summary_markdown}\n\nGhi chú ôn tập:\n${activeDoc.revision_notes}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // ignore
    }
  };

  const keyConcepts = activeDoc ? parseConcepts(activeDoc.key_concepts_json) : [];

  return (
    <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Upload & Saved Documents */}
      <div className="lg:col-span-4 space-y-5">
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Tóm tắt tài liệu học tập</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Hỗ trợ tệp PDF, DOCX, TXT (tối đa 10MB) hoặc dán trực tiếp bài giảng.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setInputTab('file')}
              className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                inputTab === 'file'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Tải tệp lên
            </button>
            <button
              type="button"
              onClick={() => setInputTab('paste')}
              className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                inputTab === 'paste'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Dán văn bản
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            {inputTab === 'file' ? (
              <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 rounded-xl p-5 text-center cursor-pointer transition-colors bg-slate-50/70 dark:bg-slate-950/60">
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <FileUp className="w-7 h-7 mx-auto text-blue-600 dark:text-blue-400 mb-2" />
                {selectedFile ? (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white break-all">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">{formatFileSize(selectedFile.size)}</p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Nhấn để chọn tệp tài liệu
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Định dạng: .PDF, .DOCX, .TXT · Tối đa 10MB
                    </p>
                  </div>
                )}
              </label>
            ) : (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  placeholder="Tiêu đề tài liệu (ví dụ: Bài giảng Hệ điều hành)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <textarea
                  rows={6}
                  value={pasteContent}
                  onChange={(e) => setPasteContent(e.target.value)}
                  placeholder="Dán nội dung giáo trình, slide bài giảng hoặc ghi chú môn học..."
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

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
              disabled={processing}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {processing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{processing ? 'Đang trích xuất & tóm tắt...' : 'Phân tích & Tóm tắt tài liệu'}</span>
            </button>
          </form>
        </section>

        {/* Saved Documents List */}
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Tài liệu đã xử lý ({documents.length})
          </h3>
          {loadingList ? (
            <p className="text-xs text-slate-400 py-4 text-center">Đang tải...</p>
          ) : documents.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              Chưa có tài liệu nào được tóm tắt.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {documents.map((doc) => {
                const active = activeDoc?.id === doc.id;
                return (
                  <div
                    key={doc.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border transition-colors ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800'
                        : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectDocument(doc.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {doc.file_name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {doc.file_type.toUpperCase()} · {formatFileSize(doc.file_size)} · {formatTimeVi(doc.created_at)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDoc(doc.id)}
                      title="Xóa tài liệu"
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

      {/* Right: Structured Summary Result */}
      <div className="lg:col-span-8">
        {!activeDoc ? (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
            <FileText className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Chưa chọn tài liệu hiển thị
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Tải lên tệp PDF, DOCX, TXT ở cột bên trái hoặc chọn một tài liệu đã xử lý để xem bản tóm tắt, khái niệm cốt lõi và ghi chú ôn tập.
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white break-all">
                  {activeDoc.file_name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeDoc.file_type.toUpperCase()} · {formatFileSize(activeDoc.file_size)} · Nguồn:{' '}
                  {activeDoc.provider || 'AI'} · {formatTimeVi(activeDoc.created_at)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRawText((v) => !v)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {showRawText ? 'Ẩn văn bản gốc' : 'Xem văn bản trích xuất'}
                </button>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {copiedSummary ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSummary ? 'Đã sao chép' : 'Sao chép ghi chú'}</span>
                </button>
              </div>
            </div>

            {showRawText && activeDoc.extracted_text && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 max-h-60 overflow-y-auto">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Nội dung văn bản được backend trích xuất:
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap leading-relaxed">
                  {activeDoc.extracted_text}
                </p>
              </div>
            )}

            <div className="space-y-2">
              <MarkdownRenderer content={activeDoc.summary_markdown} />
            </div>

            {keyConcepts.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookMarked className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Khái niệm và định nghĩa cốt lõi</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {keyConcepts.map((c, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1"
                    >
                      <p className="text-xs font-bold text-blue-700 dark:text-blue-400">{c.term}</p>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{c.definition}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeDoc.revision_notes && (
              <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 space-y-2">
                <h3 className="text-sm font-bold text-indigo-900 dark:text-indigo-200">
                  Ghi chú trọng tâm phục vụ ôn tập
                </h3>
                <MarkdownRenderer content={activeDoc.revision_notes} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
