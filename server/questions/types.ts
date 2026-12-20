import type { L, Role } from '../../shared/types';

export interface BankQuestion {
  id: string;
  lessonId: string;
  ref: string;
  text: L;
  /** Первый вариант — верный; перед отправкой клиенту варианты перемешиваются. */
  options: L[];
  explanation: L;
}

/** [урок, пункт, [вопрос, верный, ...неверные] ru, то же kk, пояснение ru, пояснение kk] */
export type Row = [string, string, string[], string[], string, string];

export function build(prefix: string, rows: Row[]): BankQuestion[] {
  const seen: Record<string, number> = {};
  return rows.map(([lessonId, ref, ru, kk, whyRu, whyKk]) => {
    const n = (seen[lessonId] = (seen[lessonId] ?? 0) + 1);
    const [textRu = '', ...optionsRu] = ru;
    const [textKk = '', ...optionsKk] = kk;
    if (optionsRu.length !== optionsKk.length) throw new Error(`Разные варианты ru/kk: ${textRu}`);
    return {
      id: `${prefix}-${lessonId}-${n}`,
      lessonId,
      ref,
      text: { ru: textRu, kk: textKk },
      options: optionsRu.map((o, i) => ({ ru: o, kk: optionsKk[i] as string })),
      explanation: { ru: whyRu, kk: whyKk },
    };
  });
}

export type ExamBank = Record<Role, BankQuestion[]>;
