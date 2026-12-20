export type Lang = 'ru' | 'kk';
export type Role = 'competitor' | 'expert';
export const ROLES: readonly Role[] = ['competitor', 'expert'];
export const isRole = (v: unknown): v is Role => v === 'competitor' || v === 'expert';

export type L<T = string> = Record<Lang, T>;

export interface Scenario {
  situation: string;
  action: string;
}

export interface Lesson {
  id: string;
  icon: string;
  refs: string[];
  title: L;
  theory: L<string[]>;
  /** Ключевые положения; «[6.1.2]» в конце строки — ссылка на пункт правил. */
  points: L<string[]>;
  scenario: L<Scenario>;
}

export interface Stage {
  id: string;
  title: L;
  lessonIds: string[];
}

export interface Question {
  id: string;
  text: L;
  options: { id: string; text: L }[];
}

export interface ReviewItem {
  questionId: string;
  chosenId: string | null;
  correctId: string;
  explanation: L;
  ref: string;
  lessonId: string;
}

export interface QuizResult {
  passed: boolean;
  correct: number;
  total: number;
  review: ReviewItem[];
}

export interface LessonProgress {
  completedAt: string | null;
  bestCorrect: number;
  total: number;
  tries: number;
}

export interface AttemptSummary {
  id: string;
  role: Role;
  startedAt: string;
  deadlineAt: string;
  finishedAt: string | null;
  correct: number | null;
  total: number;
  passed: boolean | null;
}

export interface ExamAttempt extends AttemptSummary {
  questions: Question[];
  answers: Record<string, string>;
  current: number;
  /** Время сервера на момент ответа — чтобы таймер не зависел от часов устройства. */
  serverNow: string;
  /** Появляется только после завершения попытки. */
  review?: ReviewItem[];
}

export interface Certificate {
  number: string;
  role: Role;
  fullName: string;
  correct: number;
  total: number;
  issuedAt: string;
}

export const ACHIEVEMENTS = ['first_step', 'rules_expert', 'professional', 'excellent', 'summit'] as const;
export type AchievementKey = (typeof ACHIEVEMENTS)[number];

export interface User {
  id: string;
  login: string;
  fullName: string;
  role: Role | null;
  isAdmin: boolean;
  /** Пароль выдан администратором и должен быть заменён. */
  mustChangePassword: boolean;
}

export interface AdminUser extends User {
  createdAt: string;
  lessons: number;
  certificateCount: number;
  /** Лучший результат экзамена в процентах. */
  best: number | null;
}

export interface AdminUserDetail extends AdminUser {
  progress: { role: Role; lessonId: string; completed: boolean; bestCorrect: number; total: number; tries: number }[];
  attempts: { id: string; role: Role; startedAt: string; percent: number | null; passed: boolean | null }[];
  certificates: Certificate[];
}

export interface UserState {
  user: User;
  progress: Record<Role, Record<string, LessonProgress>>;
  attempts: AttemptSummary[];
  certificates: Certificate[];
  achievements: Partial<Record<AchievementKey, string>>;
}

export type ApiErrorCode =
  | 'unauthorized'
  | 'bad_request'
  | 'bad_credentials'
  | 'login_taken'
  | 'name_required'
  | 'weak_password'
  | 'bad_login'
  | 'too_many_requests'
  | 'forbidden'
  | 'wrong_password'
  | 'same_password'
  | 'locked'
  | 'exam_locked'
  | 'exam_finished'
  | 'not_found'
  | 'server_error'
  | 'network';
