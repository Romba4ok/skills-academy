import { motion } from 'motion/react';
import { ArrowRight, Check, Lock, LockOpen, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { EXAM, EXCELLENT_PERCENT } from '../../shared/config';
import { lessonById } from '../../shared/content/lessons';
import { ACHIEVEMENTS, type Role } from '../../shared/types';
import { Badge } from '../components/art';
import { ClimbMap, type MapNode } from '../components/ClimbMap';
import { RoleCards } from '../components/RoleCards';
import { Reveal, Ring } from '../components/ui';
import { useLang } from '../i18n';
import { courseProgress } from '../lib/progress';
import { useStore } from '../lib/store';

export default function Course() {
  const { t } = useTranslation();
  const { state } = useStore();
  const role = state!.user.role;
  if (!role) {
    return (
      <>
        <h1 className="mb-5 text-3xl font-extrabold">{t('course.chooseRole')}</h1>
        <RoleCards />
      </>
    );
  }
  return <Dashboard key={role} role={role} />;
}

/** Урок, который открылся с прошлого визита, — для анимации разблокировки. */
function useJustUnlocked(userId: string, role: Role, nextId: string | null, hasProgress: boolean) {
  const [unlocked] = useState(() => {
    const key = `sa_next:${userId}:${role}`;
    const before = sessionStorage.getItem(key);
    return nextId && hasProgress && before !== nextId ? nextId : null;
  });
  useEffect(() => {
    if (nextId) sessionStorage.setItem(`sa_next:${userId}:${role}`, nextId);
  }, [userId, role, nextId]);
  return unlocked;
}

function Dashboard({ role }: { role: Role }) {
  const { t } = useTranslation();
  const { pick } = useLang();
  const { state } = useStore();
  const p = courseProgress(state!, role);
  const justUnlocked = useJustUnlocked(state!.user.id, role, p.nextId, p.done.size > 0);

  const nodes: MapNode[] = [
    ...p.stages.map((s) => ({ id: s.id, label: pick(s.title), status: s.status })),
    { id: 'exam', label: t('course.examStage'), status: p.examStatus },
  ];
  const active = nodes.find((n) => n.status === 'current')?.id ?? nodes[nodes.length - 1]!.id;
  const [selected, setSelected] = useState(active);
  const stage = p.stages.find((s) => s.id === selected);
  const next = p.nextId ? lessonById(p.nextId) : null;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
      <header className="xl:col-span-2">
        <h1 className="text-3xl font-extrabold sm:text-4xl">{t('course.title')}</h1>
        <p className="mt-1 text-lg text-muted">{t(`courseOf.${role}`)} · {state!.user.fullName}</p>
      </header>

      <div className="min-w-0 space-y-5">
        <Reveal><ClimbMap nodes={nodes} selected={selected} onSelect={setSelected} /></Reveal>

        <Reveal delay={0.1} className="card p-5">
          {stage ? (
            <>
              <h2 className="mb-4 text-xl font-extrabold">{t('course.stageLessons', { stage: pick(stage.title) })}</h2>
              <ul className="space-y-2.5">
                {stage.lessonIds.map((id) => {
                  const lesson = lessonById(id)!;
                  const status = p.lessonStatus(id);
                  return (
                    <li key={id} className={`flex flex-wrap items-center gap-3 rounded-2xl p-3.5 ${status === 'done' ? 'bg-[#e3f8f5]' : status === 'current' ? 'bg-[#e6eeff]' : 'bg-[#eef1f8] text-muted'}`}>
                      <span className={`grid size-9 shrink-0 place-items-center rounded-full ${status === 'done' ? 'bg-teal text-white' : status === 'current' ? 'bg-brand-strong text-white' : 'bg-white'}`}>
                        {status === 'done' && <Check size={18} strokeWidth={3} aria-label={t('course.done')} />}
                        {status === 'locked' && <Lock size={16} aria-label={t('course.locked')} />}
                        {status === 'current' && id !== justUnlocked && <Play size={15} fill="currentColor" aria-label={t('course.current')} />}
                        {status === 'current' && id === justUnlocked && <Unlocking />}
                      </span>
                      <span className="min-w-0 flex-1 basis-48 font-semibold">
                        {status === 'locked' ? pick(lesson.title) : <Link to={`/course/lesson/${id}`} className="hover:underline">{pick(lesson.title)}</Link>}
                        {id === justUnlocked && <span className="ml-2 text-xs font-bold text-teal-ink">{t('course.unlocked')}</span>}
                      </span>
                      {status === 'current' && (
                        <Link to={`/course/lesson/${id}`} className="btn btn-primary !min-h-10 !py-2 max-sm:w-full">
                          {t('common.continue')}<ArrowRight size={17} aria-hidden />
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
              {stage.status === 'locked' && <p className="mt-3 text-sm text-muted">{t('course.lockedHint')}</p>}
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold">{t('exam.title')}</h2>
                <p className="text-muted">
                  {t('exam.questions', { count: EXAM[role].questions })} · {t('exam.duration', { count: EXAM[role].minutes })} · {t('exam.pass', { percent: EXAM[role].passPercent })}
                </p>
              </div>
              <Link to="/exam" className="btn btn-primary">{t('course.goExam')}<ArrowRight size={18} aria-hidden /></Link>
            </div>
          )}
        </Reveal>
      </div>

      <aside className="grid content-start gap-5 md:grid-cols-3 xl:grid-cols-1">
        <Reveal delay={0.05} className="card flex flex-col items-center gap-3 p-5">
          <h2 className="self-start text-lg font-extrabold">{t('course.progress')}</h2>
          <Ring value={p.percent} size={170}>
            <p className="text-4xl font-extrabold">{p.percent}%</p>
            <p className="mx-auto max-w-24 text-sm text-muted">{t('course.stagesDone', { done: p.stagesDone, total: p.stagesTotal })}</p>
          </Ring>
          <p className="text-center text-sm font-semibold text-muted">{t('course.lessonsDone', { done: p.done.size, total: p.ids.length })}</p>
        </Reveal>

        <Reveal delay={0.1} className="card flex flex-col gap-3 bg-gradient-to-br from-white to-[#fff3e4] p-5">
          {next ? (
            <>
              <h2 className="text-lg font-extrabold">{t('course.nextLesson')}</h2>
              <p className="text-xl font-bold leading-snug">{pick(next.title)}</p>
              <Link to={`/course/lesson/${next.id}`} className="btn btn-primary mt-auto">{t('common.continue')}<ArrowRight size={18} aria-hidden /></Link>
            </>
          ) : (
            <>
              <h2 className="text-lg font-extrabold">{p.examPassed ? t('course.certificateReady') : t('course.allLessonsDone')}</h2>
              <Link to={p.examPassed ? '/certificate' : '/exam'} className="btn btn-primary mt-auto">
                {p.examPassed ? t('course.openCertificate') : t('course.goExam')}<ArrowRight size={18} aria-hidden />
              </Link>
            </>
          )}
        </Reveal>

        <Reveal delay={0.15} className="card p-5">
          <h2 className="mb-3 text-lg font-extrabold">{t('course.achievements')}</h2>
          <ul className="flex flex-wrap gap-2">
            {ACHIEVEMENTS.map((key) => {
              const unlocked = Boolean(state!.achievements[key]);
              const title = t(`achievements.${key}.title`);
              const text = t(`achievements.${key}.text`, { percent: EXCELLENT_PERCENT });
              return (
                <motion.li key={key} whileHover={{ scale: 1.12 }} title={`${title} — ${text}`}>
                  <Badge kind={key} unlocked={unlocked} className="h-[66px] w-[59px]" />
                  <span className="sr-only">{title}: {unlocked ? text : t('profile.notYet')}</span>
                </motion.li>
              );
            })}
          </ul>
        </Reveal>
      </aside>
    </div>
  );
}

function Unlocking() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setOpen(true), 700);
    return () => clearTimeout(timer);
  }, []);
  return (
    <motion.span key={String(open)} initial={{ rotate: -30, scale: 0.4 }} animate={{ rotate: 0, scale: [1.5, 1] }} transition={{ duration: 0.5 }}>
      {open ? <LockOpen size={17} aria-label={t('course.current')} /> : <Lock size={17} aria-hidden />}
    </motion.span>
  );
}
