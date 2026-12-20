/**
 * Урок по шагам: на экране всегда что-то одно — конспект, кусок правил с вопросом,
 * ситуация, задание или тест. Уже пройденные задания остаются смонтированными,
 * поэтому ответы не теряются, если вернуться перечитать материал.
 */
import { motion } from 'motion/react';
import { ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, CircleAlert, ClipboardCheck, Lightbulb, Lock, Puzzle, Wrench } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { LESSON_MATERIAL, insidePoint } from '../../shared/content/material';
import type { Lesson, Role } from '../../shared/types';
import { INTERACTIVES } from '../data/practice/interactives';
import { STEP_QUESTIONS } from '../data/practice/steps';
import { useLang } from '../i18n';
import { materialSteps, parseTranslation, type Block } from '../lib/material';
import { useStore } from '../lib/store';
import { LessonInteractive, ScenarioChoices, StepCheck } from './Practice';
import { Quiz } from './Quiz';
import { RuleBlock } from './RuleBlock';
import { ProgressBar, RefChip, RichPoint } from './ui';

const files = import.meta.glob<string>('../data/rules-kk/*.txt', { query: '?raw', import: 'default', eager: true });
const KK = parseTranslation(Object.values(files));

/** Заголовки в документе набраны прописными — в оглавлении урока пишем обычными. */
const tocTitle = (text: string) =>
  (text.charAt(0) + text.slice(1).toLowerCase()).replace(/worldskills/gi, 'WorldSkills').replace(/\bcis\b/gi, 'CIS').replace(/:$/, '');

interface Props {
  role: Role;
  lesson: Lesson;
  done: boolean;
  nextId: string | undefined;
}

export default function LessonFlow({ role, lesson, done, nextId }: Props) {
  const { t } = useTranslation();
  const { lang, pick } = useLang();
  const { state } = useStore();
  const steps = useMemo(() => materialSteps(LESSON_MATERIAL[lesson.id] ?? [], lang === 'kk' ? KK : undefined), [lesson.id, lang]);
  const task = INTERACTIVES[lesson.id]?.type ?? 'cards';

  // порядок экранов: конспект, шаги материала, ситуация, задание, тест
  const sections = [
    { key: 'intro', icon: Lightbulb, first: 0 },
    { key: 'material', icon: BookOpen, first: 1 },
    { key: 'scenario', icon: CircleAlert, first: steps.length + 1 },
    { key: task, icon: Puzzle, first: steps.length + 2 },
    { key: 'quiz', icon: ClipboardCheck, first: steps.length + 3 },
  ] as const;
  const total = steps.length + 4;

  const storageKey = `sa_screen:${state?.user.id}:${lesson.id}`;
  const [screen, setScreen] = useState(() => {
    const saved = Math.min(Number(localStorage.getItem(storageKey)) || 0, total - 1);
    // пройденный урок открывается сначала, а не на тесте
    return done && saved === total - 1 ? 0 : saved;
  });
  const [all, setAll] = useState(false);

  // что в уроке уже выполнено: следующий этап открывается только после предыдущего
  const practiceKey = `sa_practice:${state?.user.id}:${lesson.id}`;
  const [practice, setPractice] = useState<string[]>(() => localStorage.getItem(practiceKey)?.split(',') ?? []);
  const finish = useCallback((name: string) => setPractice((list) => (list.includes(name) ? list : [...list, name])), []);
  const finishScenario = useCallback(() => finish('scenario'), [finish]);
  const finishTask = useCallback(() => finish('task'), [finish]);
  useEffect(() => {
    if (practice.length) localStorage.setItem(practiceKey, practice.join(','));
  }, [practiceKey, practice]);
  const passed = { scenario: practice.includes('scenario'), task: practice.includes('task') };
  const answered = steps.map((_, i) => !STEP_QUESTIONS[lesson.id]?.[i] || practice.includes(`s${i}`));
  const materialDone = done || answered.every(Boolean);

  /** Выполнено ли то, без чего с этого экрана нельзя идти дальше. */
  const cleared = (index: number) => {
    if (done || index === 0) return true;
    if (index <= steps.length) return answered[index - 1]!;
    return index === steps.length + 1 ? passed.scenario : passed.task;
  };
  // самый дальний открытый экран: первый невыполненный
  let limit = 0;
  while (limit < total - 1 && cleared(limit)) limit++;
  const [jump, setJump] = useState<{ point: string | null } | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const at = Math.min(screen, limit);
  const section = sections.reduce((found, s, i) => (at >= s.first ? i : found), 0);
  const current = sections[section]!.key;
  const reading = current === 'material';
  const step = reading ? at - 1 : 0;

  useEffect(() => localStorage.setItem(storageKey, String(screen)), [storageKey, screen]);

  // прокрутка после того, как нужный экран отрисован
  useEffect(() => {
    if (!jump) return;
    if (jump.point) document.getElementById(`p-${jump.point}`)?.scrollIntoView({ behavior: 'smooth' });
    // к началу урока прокручиваем, только если оно ушло вверх
    else if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  }, [jump]);

  // нажатие на номер пункта открывает нужный шаг материала
  useEffect(() => {
    const open = (event: Event) => {
      const point = (event as CustomEvent<string>).detail;
      const exact = steps.findIndex((s) => s.some((b) => b.point === point));
      const index = exact >= 0 ? exact : steps.findIndex((s) => s.some((b) => insidePoint(b.point, point)));
      if (index < 0) return;
      event.preventDefault();
      setScreen(Math.min(1 + index, limit));
      setJump({ point: steps[index]!.find((b) => insidePoint(b.point, point))!.point });
    };
    window.addEventListener('sa:point', open);
    return () => window.removeEventListener('sa:point', open);
  }, [steps, limit]);

  const go = (index: number) => {
    setScreen(Math.min(index, limit));
    setJump({ point: null });
  };
  // при чтении «всё сразу» шаги материала пропускаются целиком
  const next = reading && all ? sections[2].first : at + 1;
  const back = reading && all ? 0 : at - 1;

  /** Название шага: первый заголовок в нём, а если его нет — ближайший предыдущий. */
  const title = (index: number) => {
    const own = steps[index]!.find((b) => b.type === 'heading');
    const before = steps.slice(0, index).flat().reverse().find((b) => b.type === 'heading');
    const block = own ?? before ?? steps[index]![0]!;
    return `${block.point} ${tocTitle(block.text ?? '')}`;
  };

  const render = (blocks: Block[]) =>
    blocks.map((b, i) => <RuleBlock key={i} block={b} anchor={blocks.findIndex((x) => x.point === b.point) === i} />);

  return (
    <div ref={top} data-lesson className="scroll-mt-20 space-y-4">
      <div>
        <nav aria-label={t('lesson.sections')} className="flex flex-wrap gap-1.5 sm:gap-2">
          {sections.map(({ key, icon, first }, i) => {
            const solved = key === 'scenario' ? passed.scenario || done : key === task ? passed.task || done : null;
            const closed = first > limit;
            const Icon = closed ? Lock : solved ? Check : icon;
            // у заданий цвет говорит о выполнении, у остальных разделов — о том, что они позади
            const green = solved ?? (key === 'material' ? materialDone : i < section);
            return (
            <button
              key={i}
              type="button"
              data-tab={key}
              aria-current={i === section ? 'step' : undefined}
              disabled={closed}
              onClick={() => go(first)}
              className={`disabled:cursor-not-allowed disabled:opacity-60 flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-2 text-[13px] font-bold sm:px-3 sm:text-sm transition-colors ${
                i === section ? 'bg-brand-strong text-white shadow-btn' : green ? 'bg-[#c9f2ec] text-teal-ink' : 'bg-white text-ink shadow-card hover:bg-[#eef3ff]'
              }`}
            >
              <Icon size={17} className="shrink-0 max-sm:hidden" aria-hidden />
              {t(`lesson.tabs.${key}`)}
            </button>
            );
          })}
        </nav>
        <div className="mt-3 flex items-center gap-4">
          <div className="flex-1">
            <ProgressBar value={Math.round(((at + 1) * 100) / total)} label={t('lesson.sections')} />
          </div>
          <p aria-live="polite" className="text-sm font-bold" data-step>{t('lesson.step', { n: at + 1, total })}</p>
        </div>
      </div>

      <div hidden={current !== 'intro'}>
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="card p-6">
            <p className="mb-3 inline-block rounded-full bg-[#ece9ff] px-3 py-1 text-xs font-bold text-[#4b3bbd]">{t('lesson.adapted')}</p>
            <h2 className="mb-4 text-2xl font-extrabold">{t('lesson.theory')}</h2>
            {pick(lesson.theory).map((text, i) => (
              <p key={text} className={`mb-3 border-l-4 pl-4 leading-relaxed ${i % 2 ? 'border-teal' : 'border-lilac'}`}>{text}</p>
            ))}
            <h3 className="mb-3 mt-5 text-lg font-extrabold">{t('lesson.points')}</h3>
            <ul className="space-y-3">
              {pick(lesson.points).map((point) => (
                <li key={point} className="flex gap-3">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-teal text-white"><Check size={16} strokeWidth={3} aria-hidden /></span>
                  <span><RichPoint text={point} /></span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <span className="text-sm font-semibold text-muted">{t('lesson.references')}:</span>
              {lesson.refs.map((r) => <RefChip key={r} point={r} />)}
            </div>
          </div>
          <div className="card overflow-hidden max-xl:hidden">
            <img src="/img/workshop.webp" alt="" width={617} height={341} className="w-full object-cover" />
            <p className="flex gap-3 bg-[#dbe9ff] p-4 font-medium"><Wrench className="shrink-0 text-brand" aria-hidden />{t('lesson.photoNote')}</p>
          </div>
        </div>
      </div>

      <section data-material hidden={!reading} className="card p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="flex items-center gap-2 text-2xl font-extrabold">
            <BookOpen className="shrink-0 text-brand" aria-hidden />
            {t('lesson.full')}
          </h2>
          {steps.length > 1 && materialDone && (
            <button type="button" className="py-1 text-sm font-bold text-brand-strong" onClick={() => setAll((v) => !v)}>
              {t(all ? 'lesson.readSteps' : 'lesson.readAll')}
            </button>
          )}
        </div>
        <p className="mt-1 text-sm text-muted">{t('lesson.fullNote')}</p>

        {!all && steps.length > 1 && (
          <nav aria-label={t('rules.contents')} className="mt-4 flex flex-wrap gap-2">
            {steps.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(1 + i)}
                disabled={1 + i > limit}
                title={title(i)}
                aria-label={`${i + 1}. ${title(i)}`}
                aria-current={i === step ? 'step' : undefined}
                className={`size-10 rounded-full text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45 ${i === step ? 'bg-brand-strong text-white' : i < step ? 'bg-[#c9f2ec] text-teal-ink' : 'bg-[#eef3ff] text-brand-strong hover:bg-[#dde7ff]'}`}
              >
                {i + 1}
              </button>
            ))}
          </nav>
        )}

        <motion.div key={all ? 'all' : step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} className="mt-4 max-w-4xl space-y-2.5 leading-relaxed">
          {reading && render(all ? steps.flat() : steps[step]!)}
        </motion.div>

        {steps.map((_, i) => (
          <div key={i} hidden={all || i !== step}>
            <StepCheck lessonId={lesson.id} step={i} onDone={finish} />
          </div>
        ))}
      </section>

      <div hidden={current !== 'scenario'} className="card bg-gradient-to-br from-white to-[#e6f9f6] p-6 sm:p-8">
        <h2 className="mb-3 flex items-center gap-2 text-2xl font-extrabold"><CircleAlert className="shrink-0 text-teal-ink" aria-hidden />{t('lesson.scenario')}</h2>
        <p className="text-lg leading-relaxed">{pick(lesson.scenario).situation}</p>
        <ScenarioChoices lessonId={lesson.id} explanation={<RichPoint text={pick(lesson.scenario).action} />} onDone={finishScenario} />
      </div>

      <div hidden={current !== task}>
        <LessonInteractive lessonId={lesson.id} onDone={finishTask} />
      </div>

      <div hidden={current !== 'quiz'}>
        {at === total - 1 && <Quiz role={role} lessonId={lesson.id} />}
      </div>

      {!cleared(at) && at < total - 1 && (
        <p data-hint className="flex items-center justify-end gap-2 text-sm font-semibold text-muted">
          <Lock size={16} className="shrink-0" aria-hidden />
          {t(reading ? 'lesson.needAnswer' : current === 'scenario' ? 'lesson.needChoice' : 'lesson.needTask')}
        </p>
      )}
      <div className="flex flex-wrap justify-between gap-3">
        {at > 0 ? (
          <button type="button" data-back className="btn btn-ghost" onClick={() => go(back)}>
            <ChevronLeft size={18} aria-hidden />{t('lesson.stepBack')}
          </button>
        ) : <span />}
        {at < total - 1 ? (
          <button type="button" data-next className="btn btn-primary !px-8" disabled={!cleared(at)} onClick={() => go(next)}>
            {t('lesson.stepNext')}<ChevronRight size={18} aria-hidden />
          </button>
        ) : done ? (
          <Link to={nextId ? `/course/lesson/${nextId}` : '/exam'} className="btn btn-primary !px-8">
            {nextId ? t('lesson.nextLesson') : t('lesson.toExam')}<ArrowRight size={18} aria-hidden />
          </Link>
        ) : <span />}
      </div>
    </div>
  );
}
