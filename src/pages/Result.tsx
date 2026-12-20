import confetti from 'canvas-confetti';
import { motion } from 'motion/react';
import { Award, Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EXAM, percentOf } from '../../shared/config';
import { lessonById } from '../../shared/content/lessons';
import type { ExamAttempt } from '../../shared/types';
import { Mountains, Trophy } from '../components/art';
import { RefChip, Reveal, Ring } from '../components/ui';
import { useLang } from '../i18n';

export default function Result({ attempt, celebrate }: { attempt: ExamAttempt; celebrate: boolean }) {
  const { t } = useTranslation();
  const { pick } = useLang();
  const [showAll, setShowAll] = useState(false);
  const percent = percentOf(attempt.correct ?? 0, attempt.total);
  const passed = Boolean(attempt.passed);
  const review = attempt.review ?? [];
  const mistakes = review.filter((r) => r.chosenId !== r.correctId);
  const shown = showAll ? review : mistakes;

  useEffect(() => {
    if (!passed || !celebrate) return;
    const fire = (x: number) =>
      void confetti({ particleCount: 70, spread: 75, origin: { x, y: 0.35 }, colors: ['#356cff', '#00b9ad', '#b9aeff', '#ffd29f'], disableForReducedMotion: true });
    fire(0.3);
    const timer = setTimeout(() => fire(0.7), 350);
    return () => {
      clearTimeout(timer);
      confetti.reset();
    };
  }, [passed, celebrate]);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Reveal className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#cfe4ff] via-[#e3ebff] to-[#ddd6ff] p-6 shadow-card sm:p-8">
        <Mountains className="pointer-events-none absolute inset-0 size-full opacity-40" />
        <div className="relative flex flex-col items-center gap-6 text-center md:flex-row md:text-left">
          {passed && (
            <motion.div initial={{ y: 60, scale: 0.3, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 13, delay: 0.2 }}>
              <Trophy className="h-40 w-36 drop-shadow-xl" />
            </motion.div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-extrabold sm:text-5xl">{t(passed ? 'exam.passedTitle' : 'exam.failedTitle')}</h1>
            <p className={`mt-3 inline-flex items-center gap-2 rounded-full px-4 py-1.5 font-bold ${passed ? 'bg-[#b9f0e9] text-[#04504c]' : 'bg-[#ffe4c4] text-[#7a4100]'}`}>
              {passed && <Check size={18} aria-hidden />}
              {passed ? t('exam.passedBadge') : t('exam.failedBadge', { percent: EXAM[attempt.role].passPercent })}
            </p>
            <p className="mt-3 font-semibold">{t('exam.score', { correct: attempt.correct, total: attempt.total })}</p>
          </div>
          <div className="rounded-full bg-white p-2 shadow-card">
            <Ring value={percent} size={150}><p className="text-4xl font-extrabold">{percent}%</p></Ring>
          </div>
        </div>
      </Reveal>

      <div className="flex flex-wrap justify-center gap-3">
        {passed && <Link to="/certificate" className="btn btn-primary"><Award size={18} aria-hidden />{t('exam.certificate')}</Link>}
        <Link to="/exam" className={`btn ${passed ? 'btn-ghost' : 'btn-primary'}`}>{t('exam.retake')}</Link>
        <Link to="/course" className="btn btn-ghost">{t('common.toCourse')}</Link>
      </div>

      <section className="card p-5 sm:p-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-extrabold">{t('exam.analysis')}</h2>
          <button type="button" className="font-bold text-brand-strong" onClick={() => setShowAll((v) => !v)}>{t(showAll ? 'exam.showMistakes' : 'exam.showAll')}</button>
        </div>
        {shown.length === 0 && <p className="rounded-2xl bg-[#e3f8f5] p-4 font-bold text-teal-ink">{t('exam.noMistakes')}</p>}
        <ol className="space-y-4">
          {shown.map((r) => {
            const q = attempt.questions.find((x) => x.id === r.questionId)!;
            const text = (id: string | null) => {
              const option = q.options.find((o) => o.id === id);
              return option ? pick(option.text) : t('exam.noAnswer');
            };
            const right = r.chosenId === r.correctId;
            const lesson = lessonById(r.lessonId);
            return (
              <li key={r.questionId} className="rounded-2xl border border-line p-4">
                <h3 className="font-bold">{attempt.questions.indexOf(q) + 1}. {pick(q.text)}</h3>
                <p className={`mt-2 rounded-xl p-2.5 ${right ? 'bg-[#e3f8f5]' : 'bg-[#ffe9e6]'}`}><strong>{t('exam.yourAnswer')}:</strong> {text(r.chosenId)}</p>
                {!right && <p className="mt-1.5 rounded-xl bg-[#e3f8f5] p-2.5"><strong>{t('exam.correctAnswer')}:</strong> {text(r.correctId)}</p>}
                <p className="mt-2 text-muted">{pick(r.explanation)}</p>
                <p className="mt-2 flex flex-wrap items-center gap-3">
                  <RefChip point={r.ref} />
                  {lesson && <Link to={`/course/lesson/${lesson.id}`} className="text-sm font-bold text-brand-strong">{t('exam.toLesson')}: {pick(lesson.title)}</Link>}
                </p>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
