import { describe, expect, it } from 'vitest';
import { EXAM } from '../shared/config';
import { COURSES, lessonIdsOf } from '../shared/content/courses';
import { LESSONS, lessonById } from '../shared/content/lessons';
import { ROLES } from '../shared/types';
import { EXAM_BANK, lessonQuestions } from '../server/questions';
import rules from '../src/data/rules.json';
import { kk } from '../src/i18n/kk';
import { ru } from '../src/i18n/ru';

const points = new Set<string>(
  rules.flatMap((s) => [String(s.num), ...s.blocks.map((b) => b.point).filter(Boolean)]),
);
const inline = (text: string) => [...text.matchAll(/\[([\d.]+)\]/g)].map((m) => m[1] as string);

describe('учебный контент', () => {
  it('курсы содержат заявленное число уроков', () => {
    expect(lessonIdsOf('competitor')).toHaveLength(8);
    expect(lessonIdsOf('expert')).toHaveLength(11);
    expect(COURSES.competitor.stages.length + 1).toBe(5);
    for (const role of ROLES) for (const id of lessonIdsOf(role)) expect(lessonById(id), id).toBeDefined();
  });

  it('все ссылки на пункты есть в тексте правил', () => {
    const used = LESSONS.flatMap((l) => [
      ...l.refs,
      ...[...l.points.ru, ...l.points.kk, l.scenario.ru.action, l.scenario.kk.action].flatMap(inline),
    ]);
    const questions = [...ROLES.flatMap((r) => EXAM_BANK[r]), ...LESSONS.flatMap((l) => lessonQuestions(l.id))];
    const missing = [...used, ...questions.map((q) => q.ref)].filter((p) => !points.has(p));
    expect([...new Set(missing)]).toEqual([]);
  });

  it('русская и казахская версии уроков совпадают по структуре', () => {
    for (const l of LESSONS) {
      expect(l.theory.kk.length, l.id).toBe(l.theory.ru.length);
      expect(l.points.kk.length, l.id).toBe(l.points.ru.length);
      l.points.ru.forEach((p, i) => expect(inline(l.points.kk[i] as string), `${l.id} #${i}`).toEqual(inline(p)));
    }
  });

  it('у каждого урока от 3 до 5 вопросов', () => {
    for (const l of LESSONS) {
      expect(lessonQuestions(l.id).length, l.id).toBeGreaterThanOrEqual(3);
      expect(lessonQuestions(l.id).length, l.id).toBeLessThanOrEqual(5);
    }
  });

  it('банки экзамена достаточно велики и без дублей', () => {
    expect(EXAM_BANK.competitor.length).toBeGreaterThanOrEqual(50);
    expect(EXAM_BANK.expert.length).toBeGreaterThanOrEqual(80);
    for (const role of ROLES) {
      const bank = EXAM_BANK[role];
      expect(bank.length).toBeGreaterThan(EXAM[role].questions);
      expect(new Set(bank.map((q) => q.id)).size).toBe(bank.length);
      expect(new Set(bank.map((q) => q.text.ru)).size).toBe(bank.length);
      expect(new Set(bank.map((q) => q.text.kk)).size).toBe(bank.length);
      for (const q of bank) {
        expect(lessonIdsOf(role), q.id).toContain(q.lessonId);
        expect(q.options.length, q.id).toBeGreaterThanOrEqual(3);
        expect(new Set(q.options.map((o) => o.ru)).size, q.id).toBe(q.options.length);
        expect(new Set(q.options.map((o) => o.kk)).size, q.id).toBe(q.options.length);
      }
    }
  });

  it('словари интерфейса имеют одинаковые ключи, региональных упоминаний нет', () => {
    const keys = (o: object, prefix = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [prefix + k]));
    expect(keys(kk)).toEqual(keys(ru));
    expect(JSON.stringify([ru, kk, LESSONS, EXAM_BANK, rules])).not.toMatch(/жетісу|жетису|jetisu|zhetysu/i);
  });
});
