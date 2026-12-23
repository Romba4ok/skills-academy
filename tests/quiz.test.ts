import { describe, expect, it } from 'vitest';
import { SEED_COMPETENCIES, SECTORS } from '../shared/content/competencies';
import { QUIZ, rankCompetencies, type QuizCandidate } from '../shared/content/quiz';

const list: QuizCandidate[] = SEED_COMPETENCIES.map((c, i) => ({ id: String(i), sector: c.sector, name: c.name, short: c.short }));
const pick = (...wanted: (number | null)[]) => wanted;
const top = (answers: (number | null)[], from = list) => rankCompetencies(from, answers)[0]?.item.name.ru;

describe('тест «Узнай своё направление»', () => {
  it('вопросы заполнены на обоих языках и ведут к известным направлениям', () => {
    const known = new Set(SECTORS.map((s) => s.id as string));
    for (const q of QUIZ) {
      expect(q.text.ru && q.text.kk).toBeTruthy();
      expect(q.options.length).toBeGreaterThanOrEqual(3);
      for (const o of q.options) {
        expect(o.text.ru && o.text.kk).toBeTruthy();
        expect(Object.keys(o.sectors ?? {}).every((s) => known.has(s))).toBe(true);
        expect((o.words ?? []).every((w) => w === w.toLowerCase())).toBe(true);
      }
    }
  });

  it('разные ответы ведут к разным компетенциям', () => {
    // фото и видео → мобилография
    expect(top(pick(1, 1, 1, null, 0, null))).toBe('Мобилография');
    // защита данных → информационная безопасность
    expect(top(pick(0, 0, 2, null, 0, 2))).toBe('Информационная безопасность');
    // общение, английский, отель
    expect(top(pick(2, 2, 3, null, 1, 0))).toBe('Отель ресепшионист (на английском)');
    // смелость и экстренные ситуации
    expect(top(pick(2, 2, null, null, 2, 2))).toBe('Спасательные работы');
    // игры и 3D
    expect(top(pick(0, 0, 0, null, 0, 3))).toBe('3D моделирование компьютерных игр');
    // новый вопрос «что создавать» различает компетенции одного направления
    expect(top(pick(0, 0, null, 0, 0, null))).toBe('Разработка мобильных приложений');
    expect(top(pick(0, 0, null, 1, 0, null))).toBe('Веб-технологии');
    expect(top(pick(0, null, 3, 2, 0, null))).toBe('IT-решения для бизнеса');
    expect(top(pick(1, 1, null, 3, 0, 3))).toBe('Графический дизайн');
  });

  it('подбор работает с любым списком: новая компетенция попадает в него по направлению и словам', () => {
    const added: QuizCandidate[] = [...list, { id: 'new', sector: 'construction', name: { ru: 'Сварочные технологии', kk: 'Дәнекерлеу технологиялары' }, short: { ru: 'Сварка металлов.', kk: 'Металды дәнекерлеу.' } }];
    expect(top(pick(3, 3, null, null, 3, null), added)).toBe('Сварочные технологии');
    // убранной из списка компетенции в результате нет
    const without = list.filter((c) => c.name.ru !== 'Мобилография');
    expect(rankCompetencies(without, pick(1, 1, 1, null, 0, null)).map((r) => r.item.name.ru)).not.toContain('Мобилография');
  });

  it('пропущенные вопросы не ломают подсчёт, без ответов ничего не подбирается', () => {
    expect(rankCompetencies(list, QUIZ.map(() => null))).toEqual([]);
    expect(rankCompetencies(list, [null, null, 2, null, null, null])[0]?.item.name.ru).toBe('Информационная безопасность');
  });
});
