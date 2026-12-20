import { describe, expect, it } from 'vitest';
import { lessonIdsOf } from '../shared/content/courses';
import { LESSON_MATERIAL } from '../shared/content/material';
import { CHOICES } from '../src/data/practice/choices';
import { INTERACTIVES } from '../src/data/practice/interactives';
import { STEP_QUESTIONS } from '../src/data/practice/steps';
import { materialSteps } from '../src/lib/material';

const ids = [...new Set([...lessonIdsOf('competitor'), ...lessonIdsOf('expert')])];
const filled = (value: unknown) => expect(JSON.stringify(value)).not.toMatch(/""/);

describe('тренировочные задания', () => {
  it('на каждый шаг чтения есть свой вопрос', () => {
    for (const id of ids) {
      expect(STEP_QUESTIONS[id]?.length, id).toBe(materialSteps(LESSON_MATERIAL[id]!).length);
      for (const [ru, kk] of STEP_QUESTIONS[id]!) {
        expect([ru.length, kk.length], id).toEqual([5, 5]);
        expect(new Set(ru.slice(1, 4)).size, ru[0]).toBe(3);
        expect(new Set(kk.slice(1, 4)).size, kk[0]).toBe(3);
      }
    }
    filled(STEP_QUESTIONS);
  });

  it('в каждом уроке три варианта действий и один интерактив', () => {
    for (const id of ids) {
      expect(CHOICES[id]?.length, id).toBe(3);
      expect(INTERACTIVES[id], id).toBeDefined();
    }
    filled(CHOICES);
    filled(INTERACTIVES);
  });

  it('в карточках есть и разрешённые, и запрещённые ситуации', () => {
    for (const [id, item] of Object.entries(INTERACTIVES)) {
      if (item.type === 'cards') expect(new Set(item.items.map((i) => i.allowed)).size, id).toBe(2);
    }
  });
});
