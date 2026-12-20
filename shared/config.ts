import type { Role } from './types';

/** Редакция правил — реквизит загруженного PDF. Меняется только вместе с документом. */
export const RULES_EDITION = 2026;
export const RULES_PDF = '/worldskills-kazakhstan-rules.pdf';

export interface ExamSettings {
  questions: number;
  minutes: number;
  passPercent: number;
}

/** Настройки учебной платформы, а не официальные нормативы WorldSkills. */
export const EXAM: Record<Role, ExamSettings> = {
  competitor: { questions: 25, minutes: 30, passPercent: 80 },
  expert: { questions: 40, minutes: 45, passPercent: 85 },
};

/** Доля верных ответов, при которой урок засчитывается. */
export const LESSON_PASS_RATIO = 2 / 3;
export const EXCELLENT_PERCENT = 90;
export const TIME_ZONE = 'Asia/Almaty';

export const yearOf = (date: Date | string): number =>
  Number(new Intl.DateTimeFormat('en', { timeZone: TIME_ZONE, year: 'numeric' }).format(new Date(date)));

/** С этого месяца идёт подготовка уже к чемпионату следующего года. */
export const SEASON_START_MONTH = 5;

/**
 * Год чемпионата, к которому готовятся в указанный день: подставляется сам,
 * переписывать его не нужно.
 */
export function seasonYear(date: Date | string = new Date()): number {
  const month = Number(new Intl.DateTimeFormat('en', { timeZone: TIME_ZONE, month: 'numeric' }).format(new Date(date)));
  return yearOf(date) + (month >= SEASON_START_MONTH ? 1 : 0);
}

export const percentOf = (correct: number, total: number): number =>
  total ? Math.floor((correct * 100) / total) : 0;
