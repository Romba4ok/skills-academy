import { describe, expect, it } from 'vitest';
import { seasonYear } from '../shared/config';
import { lessonIdsOf } from '../shared/content/courses';
import { buildPeople, buildStats, type Member, type StatsData } from '../server/stats';
import { toCsv } from '../src/lib/report';

const at = (day: string) => new Date(`${day}T10:00:00+05:00`);
const lessons = lessonIdsOf('competitor');

/** Аня прошла весь путь в марте, а экзамен сдала со второй попытки в апреле; Бек только начал в апреле. */
const data: StatsData = {
  quizzes: [
    { user: 'a', role: 'competitor', lessonId: lessons[0]!, correct: 3, total: 3, at: at('2026-03-02') },
    { user: 'b', role: 'competitor', lessonId: lessons[0]!, correct: 1, total: 3, at: at('2026-04-10') },
  ],
  lessons: lessons.map((lessonId, i) => ({ user: 'a', role: 'competitor', lessonId, completedAt: at(`2026-03-${10 + i}`) })),
  attempts: [
    { user: 'a', role: 'competitor', startedAt: at('2026-03-25'), finishedAt: at('2026-03-25'), correct: 10, total: 25, passed: false },
    { user: 'a', role: 'competitor', startedAt: at('2026-04-02'), finishedAt: at('2026-04-02'), correct: 23, total: 25, passed: true },
  ],
  certificates: [{ user: 'a', role: 'competitor', issuedAt: at('2026-04-02') }],
};

describe('статистика', () => {
  const march = buildStats(data, { from: '2026-03-01', to: '2026-03-31', role: 'all' }, '2026-04-20');
  const april = buildStats(data, { from: '2026-04-01', to: '2026-04-30', role: 'all' }, '2026-04-20');

  it('считает события выбранного периода', () => {
    expect(march.totals).toEqual({ started: 1, completed: 1, passed: 0, certificates: 0, average: 40, attempts: 1 });
    expect(april.totals).toEqual({ started: 1, completed: 0, passed: 1, certificates: 1, average: 92, attempts: 1 });
  });

  it('в воронке ведёт тех, кто начал в периоде, и дальше периода', () => {
    expect(march.funnel).toEqual({ started: 1, completed: 1, passed: 1, certified: 1 });
    expect(april.funnel).toEqual({ started: 1, completed: 0, passed: 0, certified: 0 });
  });

  it('разбивает динамику по интервалам без потерь', () => {
    expect(march.unit).toBe('week');
    expect(march.series.reduce((n, p) => n + p.started, 0)).toBe(1);
    expect(march.series.reduce((n, p) => n + p.completed, 0)).toBe(1);
    const everything = buildStats(data, { from: null, to: null, role: 'all' }, '2026-04-20');
    expect(everything.series[0]!.date <= '2026-03-02').toBe(true);
    expect(everything.series.reduce((n, p) => n + p.certificates, 0)).toBe(1);
  });

  it('фильтрует по роли и считает модули', () => {
    const experts = buildStats(data, { from: null, to: null, role: 'expert' }, '2026-04-20');
    expect(experts.totals.started).toBe(0);
    expect(experts.modules.every((m) => m.role === 'expert')).toBe(true);
    const first = buildStats(data, { from: null, to: null, role: 'competitor' }, '2026-04-20').modules[0]!;
    expect(first).toMatchObject({ learners: 2, passed: 1, tries: 2, average: 67 });
  });

  it('относит событие к дате по часовому поясу платформы', () => {
    const late: StatsData = { ...data, quizzes: [{ ...data.quizzes[1]!, at: new Date('2026-04-30T20:00:00Z') }], lessons: [], attempts: [], certificates: [] };
    expect(buildStats(late, { from: '2026-05-01', to: '2026-05-01', role: 'all' }, '2026-05-02').totals.started).toBe(1);
  });

  it('раскладывает участников по спискам', () => {
    const members: Member[] = [
      { id: 'a', login: 'anya', fullName: 'Аня', role: 'competitor' },
      { id: 'b', login: 'bek', fullName: 'Бек', role: 'competitor' },
      { id: 'c', login: 'new', fullName: 'Вера', role: 'expert' },
    ];
    const all = buildPeople(data, members, { from: null, to: null, role: 'all' });
    expect(all.map((p) => p.login)).toEqual(['anya', 'bek', 'new']);
    expect(all[0]).toMatchObject({ passed: true, attempts: 2, best: 92, lessonsDone: lessons.length, completedAt: expect.any(String) });
    expect(all[0]!.certificates).toHaveLength(1);
    expect(all[0]!.exams.map((e) => [e.correct, e.passed])).toEqual([[23, true], [10, false]]);
    expect(all[1]!.flags).toMatchObject({ started: true, notTaken: true, passed: false });
    expect(all[2]).toMatchObject({ role: 'expert', startedAt: null, lessonsDone: 0 });
    // в марте экзамен ещё не был сдан, но позже сдан — в «не сдали» не попадает
    const march = buildPeople(data, members, { from: '2026-03-01', to: '2026-03-31', role: 'competitor' });
    expect(march.map((p) => p.login)).toEqual(['anya', 'bek']);
    expect(march[0]!.flags).toMatchObject({ completed: true, passed: false, failed: false });
    expect(march[0]!.exams.map((e) => e.correct)).toEqual([10]);
  });

  it('CSV не даёт Excel принять логин за формулу', () => {
    expect(toCsv([['@sum', -5]])).toBe('\uFEFF\'@sum;-5');
  });

  it('CSV экранирует разделители и кавычки', () => {
    expect(toCsv([['a;b', 'с "кавычками"', null, 5]])).toBe('﻿"a;b";"с ""кавычками""";;5');
  });
});

describe('год чемпионата', () => {
  it('переключается на следующий 1 мая по времени Алматы', () => {
    expect(seasonYear('2026-04-30T18:59:00Z')).toBe(2026);
    expect(seasonYear('2026-04-30T19:00:00Z')).toBe(2027);
    expect(seasonYear('2026-12-20T10:00:00+05:00')).toBe(2027);
    expect(seasonYear('2027-04-15T10:00:00+05:00')).toBe(2027);
  });
});
