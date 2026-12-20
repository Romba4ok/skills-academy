import type { Certificate, Role } from './types';

export type StatsRole = Role | 'all';

export interface StatsFilter {
  /** Даты «ГГГГ-ММ-ДД» по часовому поясу платформы, обе включительно. */
  from: string | null;
  to: string | null;
  role: StatsRole;
}

export interface Totals {
  started: number;
  completed: number;
  passed: number;
  certificates: number;
  /** Средний результат завершённых попыток, %. */
  average: number | null;
  attempts: number;
}

export interface Funnel {
  started: number;
  completed: number;
  passed: number;
  certified: number;
}

export const PEOPLE_STATUSES = ['all', 'started', 'completed', 'passed', 'failed', 'notTaken', 'certified'] as const;
export type PeopleStatus = (typeof PEOPLE_STATUSES)[number];

/** Одна попытка экзамена. */
export interface ExamRecord {
  startedAt: string;
  finishedAt: string | null;
  correct: number | null;
  total: number;
  passed: boolean;
}

/** Участие одного человека в одной программе. */
export interface Person {
  userId: string;
  login: string;
  fullName: string;
  role: Role | null;
  startedAt: string | null;
  completedAt: string | null;
  lessonsDone: number;
  lessonsTotal: number;
  attempts: number;
  /** Лучший результат завершённой попытки, %. */
  best: number | null;
  passed: boolean;
  certificates: Certificate[];
  /** Попытки, начатые в выбранный период, от новых к старым. */
  exams: ExamRecord[];
  /** Подходит ли под отбор за выбранный период. */
  flags: Record<Exclude<PeopleStatus, 'all'>, boolean>;
}

export interface ModuleStats {
  role: Role;
  lessonId: string;
  learners: number;
  passed: number;
  average: number | null;
  tries: number;
}

export interface Stats {
  /** Что произошло за период. */
  totals: Totals;
  byRole: Record<Role, Totals>;
  unit: 'day' | 'week' | 'month';
  series: { date: string; started: number; completed: number; passed: number; certificates: number }[];
  /** Путь тех, кто начал обучение в выбранный период. */
  funnel: Funnel;
  modules: ModuleStats[];
}
