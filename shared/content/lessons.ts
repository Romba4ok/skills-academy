import type { Lesson } from '../types';
import { COMPETITOR_LESSONS } from './lessons-competitor';
import { EXPERT_LESSONS } from './lessons-expert';

export const LESSONS: Lesson[] = [...COMPETITOR_LESSONS, ...EXPERT_LESSONS];

const byId = new Map(LESSONS.map((l) => [l.id, l]));

export function lessonById(id: string): Lesson | undefined {
  return byId.get(id);
}
