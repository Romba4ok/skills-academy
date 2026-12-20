import { ArrowRight, Clock, ListChecks, Lock, Target } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router';
import { EXAM, percentOf } from '../../shared/config';
import type { ApiErrorCode } from '../../shared/types';
import { Reveal } from '../components/ui';
import { formatDate, useLang } from '../i18n';
import { api, errorCode } from '../lib/api';
import { courseProgress } from '../lib/progress';
import { useStore } from '../lib/store';

export default function Exam() {
  const { t } = useTranslation();
  const { lang } = useLang();
  const { state } = useStore();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const role = state!.user.role;
  if (!role) return <Navigate to="/course" replace />;

  const p = courseProgress(state!, role);
  const attempts = state!.attempts.filter((a) => a.role === role);
  const open = attempts.find((a) => !a.finishedAt);
  const settings = EXAM[role];

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const attempt = await api.startExam(role!);
      navigate(`/exam/${attempt.id}`);
    } catch (e) {
      setError(errorCode(e));
      setBusy(false);
    }
  }

  const facts = [
    { icon: ListChecks, text: t('exam.questions', { count: settings.questions }) },
    { icon: Clock, text: t('exam.duration', { count: settings.minutes }) },
    { icon: Target, text: t('exam.pass', { percent: settings.passPercent }) },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Reveal className="card bg-gradient-to-br from-white to-[#e8efff] p-6 sm:p-8">
        <p className="font-semibold text-muted">{t(`courseOf.${role}`)}</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{t('exam.title')}</h1>
        <ul className="my-5 grid gap-3 sm:grid-cols-3">
          {facts.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 rounded-2xl bg-white p-4 font-bold shadow-card">
              <Icon className="shrink-0 text-brand" aria-hidden />{text}
            </li>
          ))}
        </ul>
        <p className="leading-relaxed">{t('exam.rules')}</p>
        <p className="mt-2 text-sm text-muted">{t('exam.note')}</p>

        {!p.allLessons && !open ? (
          <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl bg-[#eef1f8] p-4">
            <Lock className="text-muted" aria-hidden />
            <div className="min-w-0 flex-1">
              <h2 className="font-extrabold">{t('exam.lockedTitle')}</h2>
              <p className="text-muted">{t('exam.lockedText', { count: p.ids.length - p.done.size })}</p>
            </div>
            <Link to="/course" className="btn btn-primary">{t('common.toCourse')}</Link>
          </div>
        ) : (
          <button type="button" className="btn btn-primary mt-6 !px-8" disabled={busy} onClick={() => void start()}>
            {t(open ? 'exam.resume' : attempts.length ? 'exam.retake' : 'exam.start')}
            <ArrowRight size={18} aria-hidden />
          </button>
        )}
        {error && <p role="alert" className="mt-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
      </Reveal>

      <Reveal delay={0.1} className="card p-6">
        <h2 className="mb-3 text-xl font-extrabold">{t('exam.history')}</h2>
        {attempts.length === 0 && <p className="text-muted">{t('exam.noHistory')}</p>}
        <ul className="divide-y divide-line">
          {attempts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span>{formatDate(a.startedAt, lang)}</span>
              {a.finishedAt ? (
                <span className={`rounded-full px-3 py-1 font-bold ${a.passed ? 'bg-[#d8f5f1] text-teal-ink' : 'bg-[#ffe9d1] text-[#8a4a00]'}`}>
                  {percentOf(a.correct ?? 0, a.total)}% · {a.correct}/{a.total}
                </span>
              ) : (
                <span className="text-muted">{t('exam.inProgress')}</span>
              )}
              <Link to={`/exam/${a.id}`} className="font-bold text-brand-strong">{a.finishedAt ? t('exam.review') : t('common.continue')}</Link>
            </li>
          ))}
        </ul>
      </Reveal>
    </div>
  );
}
