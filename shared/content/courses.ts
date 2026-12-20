import type { L, Role, Stage } from '../types';

const stage = (id: string, ru: string, kk: string, lessonIds: string[]): Stage => ({
  id,
  title: { ru, kk },
  lessonIds,
});

export interface Course {
  role: Role;
  title: L;
  stages: Stage[];
}

export const COURSES: Record<Role, Course> = {
  competitor: {
    role: 'competitor',
    title: { ru: 'Конкурсант', kk: 'Конкурсант' },
    stages: [
      stage('c1', 'Основы WSK', 'WSK негіздері', ['basics', 'c-registration']),
      stage('c2', 'Права участника', 'Қатысушы құқықтары', ['c-rights']),
      stage('c3', 'Правила площадки', 'Алаң ережелері', ['c-conduct', 'c-tasks']),
      stage('c4', 'Честность и безопасность', 'Адалдық пен қауіпсіздік', ['c-ethics', 'c-violations', 'c-safety']),
    ],
  },
  expert: {
    role: 'expert',
    title: { ru: 'Эксперт', kk: 'Сарапшы' },
    stages: [
      stage('e1', 'Основы и роли', 'Негіздер мен рөлдер', ['basics', 'e-roles']),
      stage('e2', 'Эксперты', 'Сарапшылар', ['e-duties', 'e-chief', 'e-compatriot']),
      stage('e3', 'Этика и задания', 'Этика және тапсырмалар', ['e-ethics', 'e-docs']),
      stage('e4', 'Оценивание', 'Бағалау', ['e-marking', 'e-cis']),
      stage('e5', 'Санкции и безопасность', 'Санкциялар мен қауіпсіздік', ['e-sanctions', 'e-safety']),
    ],
  },
};

export const lessonIdsOf = (role: Role): string[] => COURSES[role].stages.flatMap((s) => s.lessonIds);
