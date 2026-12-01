export type ViewId =
  | 'dashboard'
  | 'chat'
  | 'homework'
  | 'coding'
  | 'documents'
  | 'quiz'
  | 'language'
  | 'history'
  | 'settings';

export type StudyMode = 'chat' | 'homework' | 'coding' | 'language' | 'study_plan';

export interface UserProfile {
  id: number;
  full_name: string;
  email: string;
  student_id: string;
  major: string;
  university: string;
  avatar_url: string;
  preferred_language: 'vi' | 'en';
  theme_preference: 'light' | 'dark';
  created_at: string;
}

export interface AIStatus {
  hasOpenAI: boolean;
  hasGemini: boolean;
  activeProvider: 'openai' | 'gemini' | 'none';
  model: string;
}

export interface Conversation {
  id: number;
  user_id: number;
  title: string;
  mode: StudyMode;
  metadata_json: string;
  created_at: string;
  updated_at: string;
  message_count?: number;
  preview?: string;
}

export interface Message {
  id: number;
  conversation_id: number;
  role: 'user' | 'assistant';
  content: string;
  provider: string;
  model: string;
  error_message: string;
  created_at: string;
}

export interface DocumentRecord {
  id: number;
  user_id: number;
  file_name: string;
  file_type: 'pdf' | 'docx' | 'txt';
  file_size: number;
  extracted_text?: string;
  summary_markdown: string;
  key_concepts_json: string;
  revision_notes: string;
  provider: string;
  created_at: string;
}

export interface QuizRecord {
  id: number;
  user_id: number;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  question_type: 'mcq' | 'essay';
  question_count: number;
  provider: string;
  created_at: string;
  latest_score?: number | null;
  attempts?: number;
}

export interface QuizQuestion {
  id: number;
  quiz_id: number;
  question_index: number;
  question_text: string;
  options_json: string;
  correct_option: string;
  sample_answer: string;
  explanation: string;
}

export interface QuizResult {
  id: number;
  quiz_id: number;
  user_id: number;
  answers_json: string;
  score: number;
  correct_count: number;
  total_questions: number;
  completed_at: string;
}

export interface StudyHistoryItem {
  id: number;
  user_id: number;
  module_type: string;
  title: string;
  summary: string;
  reference_id: number | null;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface DashboardStats {
  totalConversations: number;
  totalDocuments: number;
  totalQuizzes: number;
  totalMessages: number;
  quizAttempts: number;
  averageQuizScore: number | null;
  recentConversations: Array<{
    id: number;
    title: string;
    mode: StudyMode;
    updated_at: string;
    last_message: string | null;
  }>;
  recentHistory: StudyHistoryItem[];
  moduleBreakdown: Array<{
    module_type: string;
    count: number;
  }>;
}
