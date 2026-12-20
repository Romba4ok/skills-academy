/** Тест урока: ответы проверяет сервер. */
import { motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LESSON_PASS_RATIO } from '../../shared/config';
import type { ApiErrorCode, Question, QuizResult, Role } from '../../shared/types';
import { useLang } from '../i18n';
import { api, errorCode } from '../lib/api';
import { useSaved } from '../lib/saved';
import { useStore } from '../lib/store';
import { ErrorState, Loading, RefChip } from './ui';

/** Что ученик отметил и что ответил сервер. Порядок вариантов тоже: сервер каждый раз их перемешивает. */
interface Saved {
  order: Record<string, string[]>;
  answers: Record<string, string>;
  result: QuizResult | null;
}

const EMPTY: Saved = { order: {}, answers: {}, result: null };

export function Quiz({ role, lessonId }: { role: Role; lessonId: string }) {
  const { t } = useTranslation();
  const { pick } = useLang();
  const { state, apply } = useStore();
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [saved, setSaved] = useSaved<Saved>(`sa_a:${state?.user.id}:${lessonId}:quiz`, () => EMPTY, (v) => Boolean(v.order && v.answers));
  const { answers, result } = saved;
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const list = await api.quiz(role, lessonId);
      // сохранённое годится, только пока вопросы и варианты те же
      setSaved((v) =>
        list.every((q) => q.options.every((o) => v.order[q.id]?.includes(o.id)))
          ? v
          : { ...EMPTY, order: Object.fromEntries(list.map((q) => [q.id, q.options.map((o) => o.id)])) },
      );
      setQuestions(list);
    } catch (e) {
      setError(errorCode(e));
    }
  }, [role, lessonId, setSaved]);

  useEffect(() => void load(), [load]);

  async function check() {
    setBusy(true);
    setError(null);
    try {
      const out = await api.checkQuiz(role, lessonId, answers);
      setSaved((v) => ({ ...v, result: out.result }));
      apply(out.state);
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  }

  if (!questions) return error ? <ErrorState code={error} onRetry={() => void load()} /> : <Loading />;
  const complete = questions.every((q) => answers[q.id]);

  return (
    <section ref={top} id="quiz" className="scroll-mt-20 rounded-3xl bg-gradient-to-br from-[#e9e5ff] to-[#f2f0ff] p-5 shadow-card sm:p-7">
      <div className="mb-5 flex items-center gap-4">
        <img src="/img/question.webp" alt="" width={136} height={120} className="hidden h-20 w-auto mix-blend-multiply sm:block" />
        <div>
          <h2 className="text-2xl font-extrabold">{t('lesson.quiz')}</h2>
          <p className="text-muted">{t('lesson.quizHint', { need: Math.ceil(questions.length * LESSON_PASS_RATIO - 1e-9), total: questions.length })}</p>
        </div>
      </div>

      <ol className="space-y-6">
        {questions.map((q, n) => {
          const review = result?.review.find((r) => r.questionId === q.id);
          const right = review && review.chosenId === review.correctId;
          return (
            <li key={q.id}>
              <motion.fieldset animate={review && !right ? { x: [0, -9, 9, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.45 }} disabled={Boolean(result)}>
                <legend className="mb-3 text-lg font-bold">{n + 1}. {pick(q.text)}</legend>
                <div className="space-y-2">
                  {[...q.options].sort((a, b) => (saved.order[q.id]?.indexOf(a.id) ?? 0) - (saved.order[q.id]?.indexOf(b.id) ?? 0)).map((o) => {
                    const chosen = answers[q.id] === o.id;
                    const isCorrect = review?.correctId === o.id;
                    const isWrong = review && chosen && !isCorrect;
                    const tone = isCorrect ? 'border-teal bg-[#dcf7f3]' : isWrong ? 'border-[#e5675a] bg-[#ffe9e6]' : chosen ? 'border-brand bg-white' : 'border-transparent bg-white/80';
                    return (
                      <label key={o.id} className={`flex min-h-12 items-center gap-3 rounded-2xl border-2 px-4 py-2.5 ${tone} ${result ? '' : 'cursor-pointer hover:border-brand/50'}`}>
                        <input type="radio" name={q.id} className="size-4 shrink-0 accent-[#2458e8]" checked={chosen} onChange={() => setSaved((v) => ({ ...v, answers: { ...v.answers, [q.id]: o.id } }))} />
                        <span className="min-w-0 flex-1">{pick(o.text)}</span>
                        {isCorrect && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring' }}><Check className="text-teal-ink" aria-label={t('lesson.correct')} /></motion.span>}
                        {isWrong && <X className="text-[#a3261b]" aria-label={t('lesson.wrong')} />}
                      </label>
                    );
                  })}
                </div>
              </motion.fieldset>
              {review && (
                <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mt-2 rounded-2xl bg-white p-4">
                  <strong className={right ? 'text-teal-ink' : 'text-[#a3261b]'}>{t(right ? 'lesson.correct' : 'lesson.wrong')}. </strong>
                  {pick(review.explanation)} <RefChip point={review.ref} />
                </motion.p>
              )}
            </li>
          );
        })}
      </ol>

      <div aria-live="polite">
        {result && (
          <motion.p initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`mt-5 rounded-2xl p-4 text-lg font-bold ${result.passed ? 'bg-[#c9f2ec] text-[#04504c]' : 'bg-[#ffe4c4] text-[#7a4100]'}`}>
            {t(result.passed ? 'lesson.passed' : 'lesson.failed', { correct: result.correct, total: result.total })}
          </motion.p>
        )}
        {error && <p role="alert" className="mt-4 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {result ? (
          <button type="button" className="btn btn-ghost" onClick={() => { setSaved(EMPTY); void load().then(() => top.current?.scrollIntoView({ behavior: 'smooth' })); }}>{t('lesson.again')}</button>
        ) : (
          <>
            <button type="button" className="btn btn-primary" disabled={!complete || busy} onClick={() => void check()}>{t('lesson.check')}</button>
            {!complete && <span className="text-sm text-muted">{t('lesson.answerAll')}</span>}
          </>
        )}
      </div>
    </section>
  );
}
