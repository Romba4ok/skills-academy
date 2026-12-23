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
  /** Компетенция конкурсанта с телефоном (видит только администратор). */
  competency: MyCompetency | null;
  /** Компетенции, за которыми закреплён эксперт. */
  expertOf: { id: string; name: L }[];
  phone: string | null;
  progress: { role: Role; lessonId: string; completed: boolean; bestCorrect: number; total: number; tries: number }[];
  attempts: { id: string; role: Role; startedAt: string; percent: number | null; passed: boolean | null }[];
  certificates: Certificate[];
}

/** Выбранная студентом компетенция. */
export interface MyCompetency {
  id: string;
  name: L;
  phone: string;
  joinedAt: string;
}

export interface UserState {
  user: User;
  /** Только у конкурсанта, который уже выбрал компетенцию. */
  competency: MyCompetency | null;
  /** Компетенции, за которыми администратор закрепил этого эксперта. */
  expertOf: { id: string; name: L }[];
  /** Телефон конкурсанта для связи с экспертами (вводится при регистрации). */
  phone: string | null;
  progress: Record<Role, Record<string, LessonProgress>>;
  attempts: AttemptSummary[];
  certificates: Certificate[];
  achievements: Partial<Record<AchievementKey, string>>;
}

/** Каталог для главной страницы: без экспертов и без каких-либо данных людей. */
export interface PublicCompetency {
  id: string;
  sector: string;
  name: L;
  short: L;
  enrollmentOpen: boolean;
  coverId: string | null;
}

/** Страница компетенции для гостя: описание и фото, без экспертов и материалов. */
export interface PublicCompetencyDetail extends PublicCompetency {
  intro: L;
  photos: CompetencyFile[];
  events: CompetencyEvent[];
}

/**
 * Запись календаря подготовки: разовая дата (`day`, ГГГГ-ММ-ДД) или регулярные занятия
 * по дням недели (`weekdays`, 1 — понедельник … 7 — воскресенье). Время по желанию, ЧЧ:ММ.
 */
export interface CompetencyEvent {
  id: string;
  day: string | null;
  weekdays: number[] | null;
  time: { from: string; to: string | null } | null;
  title: L;
}

/** Полезная ссылка в материалах: видео, курс, документация. */
export interface CompetencyLink {
  id: string;
  title: string;
  url: string;
  description: string;
}

export interface CompetencyExpert {
  id: string;
  fullName: string;
  /** Контакт для студентов, его эксперт указывает сам; приходит только записанным студентам, экспертам и администратору. */
  contact?: string;
}

/** Вид материала: план, учебный материал, задания прошлых лет, другое. */
export type FileKind = 'photo' | 'plan' | 'materials' | 'tasks' | 'other';

export interface CompetencyFile {
  id: string;
  kind: FileKind;
  name: string;
  size: number;
  year: number | null;
  description: string;
  uploadedAt: string;
}

export interface Competency {
  id: string;
  sector: string;
  name: L;
  short: L;
  /** Текст эксперта: что за компетенция и направления подготовки. */
  intro: L;
  enrollmentOpen: boolean;
  archived: boolean;
  experts: CompetencyExpert[];
  /** Первое фото страницы: картинка карточки в каталоге. Если его нет, показывается значок категории. */
  coverId: string | null;
  /** Студент записан именно в эту компетенцию. */
  mine: boolean;
}

export interface CompetencyDetail extends Competency {
  /** Фото страницы видят все вошедшие, как и описание. */
  photos: CompetencyFile[];
  /** Материалы (без фото) видны записанным студентам и закреплённым экспертам; остальным — null. */
  files: CompetencyFile[] | null;
  /** Ссылки видны тем же, кому и материалы. */
  links: CompetencyLink[] | null;
  /** Календарь подготовки видят все. */
  events: CompetencyEvent[];
}

export interface ExpertStudent {
  id: string;
  fullName: string;
  login: string;
  phone: string;
  joinedAt: string;
  lessonsDone: number;
  lessonsTotal: number;
  /** Лучший результат экзамена, %. */
  best: number | null;
  passed: boolean;
  certified: boolean;
}

export interface ExpertPanel {
  competency: Competency;
  files: CompetencyFile[];
  links: CompetencyLink[];
  events: CompetencyEvent[];
  students: ExpertStudent[];
}

export interface AdminCompetency extends Competency {
  students: number;
  /** Сколько записанных студентов: прошли все уроки, сдали экзамен, получили сертификат. */
  progress: { learned: number; passed: number; certified: number };
}

export interface AdminCompetencyStudent {
  id: string;
  fullName: string;
  login: string;
  phone: string;
  joinedAt: string;
}

export interface ExpertCandidate {
  id: string;
  fullName: string;
  login: string;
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
  | 'phone_invalid'
  | 'enrollment_closed'
  | 'file_too_large'
  | 'file_type'
  | 'too_many_files'
  | 'too_many_items'
  | 'has_students'
  | 'confirm_mismatch'
  | 'bad_url'
  | 'not_found'
  | 'server_error'
  | 'network';
