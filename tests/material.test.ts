import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lessonIdsOf } from '../shared/content/courses';
import { LESSON_MATERIAL, insidePoint } from '../shared/content/material';
import { EXAM_BANK, lessonQuestions } from '../server/questions';
import { BLOCKS, materialFor, materialSteps, parseTranslation } from '../src/lib/material';

const dir = 'src/data/rules-kk';
const kk = parseTranslation(readdirSync(dir).map((f) => readFileSync(`${dir}/${f}`, 'utf8')));
const covers = (refs: string[], point: string) => refs.some((r) => insidePoint(point, r));
const numbers = (s: string) => (s.match(/\d+/g) ?? []).sort().join(' ');

describe('полный материал уроков', () => {
  it('на каждый вопрос урока есть ответ в тексте этого же урока', () => {
    for (const role of ['competitor', 'expert'] as const) {
      for (const id of lessonIdsOf(role)) {
        expect(materialFor(LESSON_MATERIAL[id] ?? []).length, id).toBeGreaterThan(0);
        for (const q of lessonQuestions(id)) expect(covers(LESSON_MATERIAL[id]!, q.ref), `${id}: п. ${q.ref}`).toBe(true);
      }
    }
  });

  it('все вопросы экзамена покрыты уроками курса', () => {
    for (const role of ['competitor', 'expert'] as const) {
      const refs = lessonIdsOf(role).flatMap((id) => LESSON_MATERIAL[id]!);
      const missing = [...new Set(EXAM_BANK[role].map((q) => q.ref).filter((ref) => !covers(refs, ref)))];
      expect(missing, role).toEqual([]);
    }
  });

  it('курс эксперта содержит весь документ', () => {
    const refs = lessonIdsOf('expert').flatMap((id) => LESSON_MATERIAL[id]!);
    expect([...new Set(BLOCKS.filter((b) => !covers(refs, b.point)).map((b) => b.point))]).toEqual([]);
  });

  it('переведён каждый фрагмент, числа совпадают с оригиналом', () => {
    expect(kk.size).toBe(BLOCKS.length);
    const wrong = BLOCKS.flatMap((b, i) => {
      const source = b.type === 'table' ? b.rows!.flat().join(' ') : (b.text ?? '');
      const target = kk.get(i);
      if (target === undefined) return [`${i}: нет перевода`];
      return numbers(source) === numbers(target) ? [] : [`${i} (п. ${b.point}): [${numbers(source)}] ≠ [${numbers(target)}]`];
    });
    expect(wrong).toEqual([]);
  });

  it('в таблицах перевода столько же строк и ячеек', () => {
    BLOCKS.forEach((b, i) => {
      if (b.type !== 'table') return;
      const rows = kk.get(i)!.split(' || ').map((r) => r.split('|').length);
      expect(rows, `таблица ${i}`).toEqual(b.rows!.map((r) => r.length));
    });
  });
});

describe('чтение по шагам', () => {
  it('шаги вместе дают весь материал урока, без пустых и без оборванных заголовков', () => {
    for (const [id, refs] of Object.entries(LESSON_MATERIAL)) {
      const steps = materialSteps(refs);
      expect(steps.flat(), id).toEqual(materialFor(refs));
      steps.forEach((s, i) => {
        expect(s.length, `${id} шаг ${i + 1}`).toBeGreaterThan(0);
        if (i < steps.length - 1) expect(s.at(-1)!.type, `${id} шаг ${i + 1}`).not.toBe('heading');
      });
      expect(materialSteps(refs, kk).map((s) => s.length), id).toEqual(steps.map((s) => s.length));
    }
  });
});
