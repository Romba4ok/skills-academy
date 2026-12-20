import { COMPETITOR_EXAM } from './exam-competitor';
import { EXPERT_EXAM } from './exam-expert';
import { SHARED_EXAM } from './exam-shared';
import { LESSON_QUESTIONS } from './lesson-quizzes';
import type { BankQuestion, ExamBank } from './types';

export type { BankQuestion };

export const EXAM_BANK: ExamBank = {
  competitor: [...SHARED_EXAM, ...COMPETITOR_EXAM],
  expert: [...SHARED_EXAM, ...EXPERT_EXAM],
};

export const lessonQuestions = (lessonId: string): BankQuestion[] =>
  LESSON_QUESTIONS.filter((q) => q.lessonId === lessonId);
