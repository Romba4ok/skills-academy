import { COURSES, lessonIdsOf } from '../../shared/content/courses';
import type { Role, UserState } from '../../shared/types';

export type Status = 'done' | 'current' | 'locked';

export function courseProgress(state: UserState, role: Role) {
  const ids = lessonIdsOf(role);
  const done = new Set(ids.filter((id) => state.progress[role][id]?.completedAt));
  const nextId = ids.find((id) => !done.has(id)) ?? null;
  const allLessons = done.size === ids.length;
  const examPassed = state.attempts.some((a) => a.role === role && a.passed);

  const lessonStatus = (id: string): Status => (done.has(id) ? 'done' : id === nextId ? 'current' : 'locked');

  const stages = COURSES[role].stages.map((stage) => {
    const complete = stage.lessonIds.every((id) => done.has(id));
    const status: Status = complete ? 'done' : nextId && stage.lessonIds.includes(nextId) ? 'current' : 'locked';
    return { ...stage, status };
  });
  const examStatus: Status = examPassed ? 'done' : allLessons ? 'current' : 'locked';

  return {
    ids,
    done,
    nextId,
    allLessons,
    examPassed,
    examStatus,
    stages,
    lessonStatus,
    stagesDone: stages.filter((s) => s.status === 'done').length + (examPassed ? 1 : 0),
    stagesTotal: stages.length + 1,
    percent: Math.floor(((done.size + (examPassed ? 1 : 0)) * 100) / (ids.length + 1)),
  };
}
