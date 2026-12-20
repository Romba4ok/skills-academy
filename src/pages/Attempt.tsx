import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import type { ApiErrorCode, ExamAttempt } from '../../shared/types';
import { ErrorState, Loading, Modal } from '../components/ui';
import { useLang } from '../i18n';
import { api, errorCode } from '../lib/api';
import { useStore } from '../lib/store';
import Result from './Result';

export default function Attempt() {
  const { attemptId = '' } = useParams();
  return <AttemptView key={attemptId} id={attemptId} />;
}

function AttemptView({ id }: { id: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState<ExamAttempt | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setAttempt(await api.attempt(id));
    } catch (e) {
      setError(errorCode(e));
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  const finished = useCallback(
    (result: ExamAttempt) => {
      setAttempt(result);
      // отметка для конфетти: только сразу после сдачи, не при повторном просмотре
      navigate(location.pathname, { replace: true, state: { justFinished: true } });
      window.scrollTo(0, 0);
    },
    [navigate, location.pathname],
  );

  if (error) return <ErrorState code={error} onRetry={() => void load()} />;
  if (!attempt) return <Loading />;
  if (attempt.finishedAt) {
    return <Result attempt={attempt} celebrate={Boolean((location.state as { justFinished?: boolean } | null)?.justFinished)} />;
  }
  return <Runner attempt={attempt} onFinished={finished} />;
}

function Runner({ attempt, onFinished }: { attempt: ExamAttempt; onFinished: (a: ExamAttempt) => void }) {
  const { t } = useTranslation();
  const { pick } = useLang();
  const { apply, refresh } = useStore();
  const [answers, setAnswers] = useState(attempt.answers);
  const [current, setCurrent] = useState(attempt.current);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [submitError, setSubmitError] = useState<ApiErrorCode | null>(null);

  // разница часов сервера и устройства
  const [offset] = useState(() => Date.parse(attempt.serverNow) - Date.now());
  const remaining = useCallback(() => Math.max(0, Math.ceil((Date.parse(attempt.deadlineAt) - Date.now() - offset) / 1000)), [attempt.deadlineAt, offset]);
  const [seconds, setSeconds] = useState(remaining);

  const latest = useRef({ answers, current });
  latest.current = { answers, current };
  const queue = useRef(Promise.resolve());
  const submitting = useRef(false);
  const dirty = useRef(false);

  // сохраняем черновик строго по очереди, чтобы старый запрос не перетёр новый
  const save = useCallback(() => {
    queue.current = queue.current.then(async () => {
      if (submitting.current) return;
      try {
        const saved = await api.saveAttempt(attempt.id, latest.current.answers, latest.current.current);
        setSaveFailed(false);
        dirty.current = false;
        if (saved.finishedAt) {
          await refresh();
          onFinished(saved);
        }
      } catch (e) {
        setSaveFailed(errorCode(e) === 'network' || errorCode(e) === 'server_error');
      }
    });
  }, [attempt.id, onFinished, refresh]);

  useEffect(() => {
    if (!dirty.current) return;
    const timer = setTimeout(save, 250);
    return () => clearTimeout(timer);
  }, [answers, current, save]);

  useEffect(() => {
    if (!saveFailed) return;
    const timer = setInterval(save, 4000);
    return () => clearInterval(timer);
  }, [saveFailed, save]);

  const submit = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setSubmitError(null);
    try {
      await queue.current;
      const out = await api.submitAttempt(attempt.id, latest.current.answers);
      apply(out.state);
      onFinished(out.attempt);
    } catch (e) {
      submitting.current = false;
      setSubmitError(errorCode(e));
      setBusy(false);
      setConfirm(false);
    }
  }, [attempt.id, apply, onFinished]);

  useEffect(() => {
    const timer = setInterval(() => setSeconds(remaining()), 500);
    return () => clearInterval(timer);
  }, [remaining]);

  // время вышло — сдаём; при обрыве связи повторяем
  useEffect(() => {
    if (seconds > 0) return;
    void submit();
    const timer = setInterval(() => void submit(), 4000);
    return () => clearInterval(timer);
  }, [seconds, submit]);

  const question = attempt.questions[current]!;
  const total = attempt.questions.length;
  const answered = attempt.questions.filter((q) => answers[q.id]).length;
  const go = (index: number) => {
    dirty.current = true;
    setCurrent(Math.min(Math.max(index, 0), total - 1));
  };
  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="sticky top-[68px] z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/95 p-4 shadow-card backdrop-blur lg:top-3 xl:col-span-2">
        <h1 className="text-lg font-extrabold">{t('exam.title')} · {t(`roles.${attempt.role}`)}</h1>
        <p className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xl font-extrabold tabular-nums ${seconds < 60 ? 'bg-[#ffe9e6] text-[#a3261b]' : 'bg-[#eaf0ff]'}`} role="timer">
          <Clock size={20} aria-hidden /><span className="sr-only">{t('exam.timeLeft')}: </span>{time}
        </p>
      </div>

      <section className="card min-w-0 p-5 sm:p-8">
        {saveFailed && <p role="alert" className="mb-4 rounded-xl bg-[#fff1dd] p-3 font-semibold">{t('exam.autosaveError')}</p>}
        {submitError && <p role="alert" className="mb-4 rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${submitError}`)}</p>}
        <motion.fieldset key={question.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} disabled={busy || seconds === 0}>
          <legend className="mb-5 block w-full">
            <span className="mb-1 block text-sm font-bold text-brand-strong">{t('exam.question', { n: current + 1, total })}</span>
            <span className="text-xl font-extrabold leading-snug sm:text-2xl">{pick(question.text)}</span>
          </legend>
          <div className="space-y-3">
            {question.options.map((o) => (
              <label key={o.id} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors ${answers[question.id] === o.id ? 'border-brand bg-[#eef3ff]' : 'border-line hover:border-brand/40'}`}>
                <input
                  type="radio"
                  name={question.id}
                  className="size-4 shrink-0 accent-[#2458e8]"
                  checked={answers[question.id] === o.id}
                  onChange={() => {
                    dirty.current = true;
                    setAnswers((a) => ({ ...a, [question.id]: o.id }));
                  }}
                />
                <span>{pick(o.text)}</span>
              </label>
            ))}
          </div>
        </motion.fieldset>
        <div className="mt-6 flex justify-between gap-2 [&>button]:max-sm:flex-1 [&>button]:max-sm:!px-2">
          <button type="button" className="btn btn-ghost" disabled={current === 0} onClick={() => go(current - 1)}>
            <ChevronLeft size={18} aria-hidden />{t('exam.prev')}
          </button>
          <button type="button" className="btn btn-primary" disabled={current === total - 1} onClick={() => go(current + 1)}>
            {t('exam.nextQ')}<ChevronRight size={18} aria-hidden />
          </button>
        </div>
      </section>

      <aside className="card h-fit p-5 xl:sticky xl:top-24">
        <h2 className="mb-3 font-extrabold">{t('exam.navigator')}</h2>
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(42px,1fr))] gap-2">
          {attempt.questions.map((q, i) => (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={i === current ? 'step' : undefined}
                aria-label={`${i + 1}: ${t(answers[q.id] ? 'exam.isAnswered' : 'exam.isSkipped')}`}
                className={`h-11 w-full rounded-xl border-2 font-bold ${answers[q.id] ? 'border-teal-ink bg-teal-ink text-white' : 'border-dashed border-[#b9c4de] text-muted'} ${i === current ? 'ring-4 ring-brand/40' : ''}`}
              >
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
        <p className="mt-4 flex justify-between text-sm font-semibold">
          <span className="text-teal-ink">{t('exam.answered', { count: answered })}</span>
          <span className="text-muted">{t('exam.skipped', { count: total - answered })}</span>
        </p>
        <button type="button" className="btn btn-primary mt-4 w-full" disabled={busy} onClick={() => setConfirm(true)}>{t('exam.finish')}</button>
      </aside>

      <Modal open={confirm} onClose={() => setConfirm(false)} label={t('exam.confirmTitle')}>
        <h2 className="text-2xl font-extrabold">{t('exam.confirmTitle')}</h2>
        <p className="my-4">{answered === total ? t('exam.confirmAll') : t('exam.confirmSkipped', { count: total - answered })}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>{t('exam.keep')}</button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit()}>{t('exam.confirm')}</button>
        </div>
      </Modal>
    </div>
  );
}
