/**
 * Тренировочные задания урока. На зачёт и сертификат не влияют, поэтому
 * ответы хранятся на клиенте и не повторяют банк экзамена.
 */
export type Pair = [ru: string, kk: string];

/** Вопрос после шага: [вопрос, верный ответ, неверный, неверный, пояснение] на ru и kk. */
export type StepQuestion = [ru: [string, string, string, string, string], kk: [string, string, string, string, string]];

/** Ситуация с выбором: три действия, первое верное; у каждого — что будет дальше. */
export type Choice = [action: Pair, outcome: Pair];

export type Interactive =
  | { type: 'cards'; items: { text: Pair; allowed: boolean; why: Pair }[] }
  | { type: 'match'; pairs: [left: Pair, right: Pair][] }
  | { type: 'timeline'; events: [when: Pair, what: Pair][] };
