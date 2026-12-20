/** Тренировочные задания урока: вопрос после шага, ситуация с выбором и интерактив. */
import { motion } from 'motion/react';
import { Check, ChevronRight, Puzzle, RotateCcw, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CHOICES } from '../data/practice/choices';
import { INTERACTIVES } from '../data/practice/interactives';
import { STEP_QUESTIONS } from '../data/practice/steps';
import type { Interactive, Pair } from '../data/practice/types';
import { useLang } from '../i18n';
import { useSaved } from '../lib/saved';
import { useStore } from '../lib/store';

/** Выбор строки по текущему языку. */
function usePair() {
  const { lang } = useLang();
  return (pair: Pair) => pair[lang === 'kk' ? 1 : 0];
}

function shuffled(length: number): number[] {
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  // порядок «как в ответе» сделал бы задание бессмысленным
  if (length > 2 && order.every((v, i) => v === i)) order.push(order.shift()!);
  return order;
}

/** Ключ, под которым браузер помнит выбор ученика в этом уроке. */
function useAnswerKey(lessonId: string, name: string) {
  const { state } = useStore();
  return `sa_a:${state?.user.id}:${lessonId}:${name}`;
}

interface Choice {
  order: number[];
  picked: number | null;
}

/** Порядок вариантов и выбранный из трёх. */
function useChoice(key: string) {
  const [saved, setSaved] = useSaved<Choice>(key, () => ({ order: shuffled(3), picked: null }), (v) => v.order?.length === 3);
  return [saved.order, saved.picked, (picked: number) => setSaved((v) => ({ ...v, picked }))] as const;
}

const SHAKE = { x: [0, -9, 9, -5, 5, 0] };
const tone = (state: 'right' | 'wrong' | 'idle') =>
  state === 'right' ? 'border-teal bg-[#dcf7f3]' : state === 'wrong' ? 'border-[#e5675a] bg-[#ffe9e6]' : 'border-line bg-white hover:border-brand/50';

export function StepCheck({ lessonId, step, onDone }: { lessonId: string; step: number; onDone: (name: string) => void }) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const item = STEP_QUESTIONS[lessonId]?.[step];
  const [order, picked, setPicked] = useChoice(useAnswerKey(lessonId, `step${step}`));
  useEffect(() => {
    if (picked === 0) onDone(`s${step}`);
  }, [picked, step, onDone]);
  if (!item) return null;
  const [question, ...rest] = item[lang === 'kk' ? 1 : 0];
  const why = rest[3]!;

  return (
    <motion.div data-step-check initial={false} animate={picked !== null && picked !== 0 ? SHAKE : { x: 0 }} className="mt-6 max-w-4xl rounded-2xl bg-gradient-to-br from-[#eeebff] to-[#f6f5ff] p-4 sm:p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-[#4b3bbd]">{t('practice.check')}</p>
      <p className="mt-1 text-lg font-bold">{question}</p>
      <div className="mt-3 space-y-2">
        {order.map((i) => {
          const state = picked === null ? 'idle' : i === 0 && (picked === 0 || picked === i) ? 'right' : picked === i ? 'wrong' : 'idle';
          return (
            <button key={i} type="button" data-right={i === 0 || undefined} aria-pressed={picked === i} onClick={() => setPicked(i)} disabled={picked === 0} className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 px-4 py-2.5 text-left ${tone(state)}`}>
              <span className="min-w-0 flex-1">{rest[i]}</span>
              {state === 'right' && <Check className="shrink-0 text-teal-ink" aria-label={t('lesson.correct')} />}
              {state === 'wrong' && <X className="shrink-0 text-[#a3261b]" aria-label={t('lesson.wrong')} />}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="mt-3 font-medium">
        {picked === 0 && <><strong className="text-teal-ink">{t('lesson.correct')}. </strong>{why}</>}
        {picked !== null && picked !== 0 && <strong className="text-[#a3261b]">{t('practice.tryAgain')}</strong>}
      </p>
    </motion.div>
  );
}

export function ScenarioChoices({ lessonId, explanation, onDone }: { lessonId: string; explanation: React.ReactNode; onDone: () => void }) {
  const { t } = useTranslation();
  const pick = usePair();
  const choices = CHOICES[lessonId] ?? [];
  const [order, picked, setPicked] = useChoice(useAnswerKey(lessonId, 'scenario'));

  return (
    <div data-scenario>
      <p className="mt-4 font-bold">{t('practice.whatDo')}</p>
      <div className="mt-2 space-y-2">
        {order.map((i) => {
          const choice = choices[i];
          if (!choice) return null;
          const state = picked !== i ? 'idle' : i === 0 ? 'right' : 'wrong';
          return (
            <button key={i} type="button" data-right={i === 0 || undefined} aria-pressed={picked === i} onClick={() => { setPicked(i); if (i === 0) onDone(); }} className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 px-4 py-2.5 text-left ${tone(state)}`}>
              <span className="min-w-0 flex-1">{pick(choice[0])}</span>
              {state === 'right' && <Check className="shrink-0 text-teal-ink" aria-label={t('lesson.correct')} />}
              {state === 'wrong' && <X className="shrink-0 text-[#a3261b]" aria-label={t('lesson.wrong')} />}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {picked !== null && choices[picked] && (
          <motion.div key={picked} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-3 space-y-2 rounded-2xl bg-white p-4">
            <p><strong>{t('practice.outcome')} </strong>{pick(choices[picked][1])}</p>
            {picked === 0 && <p className="leading-relaxed"><strong className="block text-teal-ink">{t('lesson.action')}</strong>{explanation}</p>}
          </motion.div>
        )}
      </div>
    </div>
  );
}

export function LessonInteractive({ lessonId, onDone }: { lessonId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const data = INTERACTIVES[lessonId];
  const [round, setRound] = useState(0);
  const key = useAnswerKey(lessonId, 'game');
  if (!data) return null;
  return (
    <section data-interactive={data.type} className="rounded-3xl bg-gradient-to-br from-[#dcf5f2] to-[#eef6ff] p-5 shadow-card sm:p-7">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-extrabold">
            <Puzzle className="shrink-0 text-teal-ink" aria-hidden />
            {t(`practice.${data.type}`)}
          </h2>
          <p className="text-muted">{t(`practice.${data.type}Hint`)} {t('practice.note')}</p>
        </div>
        <button type="button" className="btn btn-ghost !min-h-10 !py-2" onClick={() => { localStorage.removeItem(key); setRound((n) => n + 1); }}>
          <RotateCcw size={17} aria-hidden />{t('practice.again')}
        </button>
      </div>
      <Game key={`${lessonId}:${round}`} data={data} storageKey={key} onDone={onDone} />
    </section>
  );
}

function Game({ data, ...rest }: { data: Interactive; storageKey: string; onDone: () => void }) {
  if (data.type === 'cards') return <Cards items={data.items} {...rest} />;
  if (data.type === 'match') return <Match pairs={data.pairs} {...rest} />;
  return <Timeline events={data.events} {...rest} />;
}

/** Итог задания: появляется, когда оно пройдено до конца. */
function Done({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => onDone(), [onDone]);
  return (
    <motion.p data-done initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-4 rounded-2xl bg-[#c9f2ec] p-4 text-lg font-bold text-[#04504c]">
      {text}
    </motion.p>
  );
}

function Cards({ items, storageKey, onDone }: { items: Extract<Interactive, { type: 'cards' }>['items']; storageKey: string; onDone: () => void }) {
  const { t } = useTranslation();
  const pick = usePair();
  const [run, setRun] = useSaved(
    storageKey,
    () => ({ order: shuffled(items.length), index: 0, answer: null as boolean | null, score: 0 }),
    (v) => v.order?.length === items.length,
  );
  const { order, index, answer, score } = run;
  const item = items[order[index]!];

  if (!item) return <div aria-live="polite"><Done text={t('practice.score', { correct: score, total: items.length })} onDone={onDone} /></div>;
  const right = answer === item.allowed;
  const choose = (value: boolean) => {
    setRun((r) => ({ ...r, answer: value, score: r.score + (value === item.allowed ? 1 : 0) }));
  };

  return (
    <div>
      <p className="mb-2 text-sm font-bold">{t('practice.card', { n: index + 1, total: items.length })}</p>
      <motion.div key={index} initial={{ opacity: 0, x: 50 }} animate={answer !== null && !right ? { opacity: 1, x: [0, -9, 9, -5, 5, 0] } : { opacity: 1, x: 0 }} className="rounded-2xl bg-white p-5 shadow-card">
        <p className="text-xl font-bold leading-snug">{pick(item.text)}</p>
        {answer === null ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button type="button" className="btn border-2 !border-teal bg-[#dcf7f3] text-[#04504c]" onClick={() => choose(true)}>
              <Check size={18} aria-hidden />{t('practice.allowed')}
            </button>
            <button type="button" className="btn border-2 !border-[#e5675a] bg-[#ffe9e6] text-[#8c1d13]" onClick={() => choose(false)}>
              <X size={18} aria-hidden />{t('practice.violation')}
            </button>
          </div>
        ) : (
          <div aria-live="polite">
            <p className={`mt-4 rounded-xl p-3 ${right ? 'bg-[#dcf7f3]' : 'bg-[#ffe9e6]'}`}>
              <strong>{t(right ? 'lesson.correct' : 'lesson.wrong')}: {t(item.allowed ? 'practice.allowed' : 'practice.violation')}. </strong>
              {pick(item.why)}
            </p>
            <button type="button" className="btn btn-primary mt-3" onClick={() => setRun((r) => ({ ...r, index: r.index + 1, answer: null }))}>
              {t('practice.nextCard')}<ChevronRight size={18} aria-hidden />
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}

/** У каждой пары свой цвет: на стрелке, номере и обеих карточках. */
const PAIR_COLORS = ['#2a6bff', '#0a8f84', '#7a4fe0', '#c2620a', '#c92a67', '#475569'];
const pairColor = (n: number) => PAIR_COLORS[n % PAIR_COLORS.length]!;

interface Link {
  pair: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Координаты стрелок от левой карточки к правой; пересчитываются при любом изменении размеров. */
function useLinks(solved: number[]) {
  const ref = useRef<HTMLDivElement>(null);
  const [links, setLinks] = useState<Link[]>([]);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const measure = () => {
      const origin = box.getBoundingClientRect();
      setLinks(
        solved.flatMap((pair) => {
          const a = box.querySelector(`[data-left="${pair}"]`)?.getBoundingClientRect();
          const b = box.querySelector(`[data-right-of="${pair}"]`)?.getBoundingClientRect();
          // скрытая вкладка урока имеет нулевые размеры
          if (!a?.width || !b?.width) return [];
          return [{ pair, x1: a.right - origin.left, y1: a.top + a.height / 2 - origin.top, x2: b.left - origin.left, y2: b.top + b.height / 2 - origin.top }];
        }),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    box.querySelectorAll('button').forEach((button) => observer.observe(button));
    return () => observer.disconnect();
  }, [solved]);
  return { ref, links };
}

function Match({ pairs, storageKey, onDone }: { pairs: [Pair, Pair][]; storageKey: string; onDone: () => void }) {
  const { t } = useTranslation();
  const pick = usePair();
  const [run, setRun] = useSaved(
    storageKey,
    () => ({ order: shuffled(pairs.length), solved: [] as number[] }),
    (v) => v.order?.length === pairs.length,
  );
  const { order: rightOrder, solved } = run;
  const [selected, setSelected] = useState<number | null>(null);
  const [miss, setMiss] = useState<number | null>(null);
  const { ref, links } = useLinks(solved);

  const answer = (i: number) => {
    if (selected === null) return;
    if (i === selected) {
      setRun((r) => ({ ...r, solved: [...r.solved, i] }));
      setSelected(null);
      setMiss(null);
    } else setMiss(i);
  };
  const style = (done: boolean, active: boolean) =>
    `w-full min-h-14 hyphens-auto break-words rounded-2xl border-2 px-2 py-2.5 text-left text-[13px] font-semibold sm:px-3 sm:text-base ${done ? '' : active ? 'border-brand bg-[#e4ecff]' : 'border-transparent bg-white'}`;

  const paint = (i: number) => {
    if (!solved.includes(i)) return undefined;
    const color = pairColor(solved.indexOf(i));
    return { borderColor: color, backgroundColor: `${color}14` };
  };
  const badge = (i: number) =>
    solved.includes(i) && (
      <span className="mr-1.5 inline-grid size-5 place-items-center rounded-full align-text-bottom text-xs font-extrabold text-white" style={{ backgroundColor: pairColor(solved.indexOf(i)) }}>
        {solved.indexOf(i) + 1}
      </span>
    );

  return (
    <div>
      <div ref={ref} className="relative grid grid-cols-2 gap-7 sm:gap-20">
        <ul className="space-y-2">
          {pairs.map(([left], i) => (
            <li key={i}>
              <button type="button" data-left={i} disabled={solved.includes(i)} aria-pressed={selected === i} onClick={() => { setSelected(i); setMiss(null); }} style={paint(i)} className={style(solved.includes(i), selected === i)}>
                {badge(i)}
                {pick(left)}
              </button>
            </li>
          ))}
        </ul>
        <ul className="space-y-2">
          {rightOrder.map((i) => (
            <motion.li key={i} animate={miss === i ? SHAKE : { x: 0 }}>
              <button type="button" data-right-of={i} disabled={solved.includes(i)} onClick={() => answer(i)} style={paint(i)} className={`${style(solved.includes(i), false)} ${miss === i ? '!border-[#e5675a] !bg-[#ffe9e6]' : ''}`}>
                {badge(i)}
                {pick(pairs[i]![1])}
              </button>
            </motion.li>
          ))}
        </ul>
        <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
          {links.map(({ pair, x1, y1, x2, y2 }) => {
            const color = pairColor(solved.indexOf(pair));
            const middle = (x1 + x2) / 2;
            return (
              <g key={pair} data-arrow={pair}>
                <circle cx={x1} cy={y1} r={4.5} fill={color} />
                <motion.path d={`M${x1} ${y1}C${middle} ${y1} ${middle} ${y2} ${x2 - 8} ${y2}`} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45 }} />
                <motion.path d={`M${x2} ${y2}l-11 -6.5v13z`} fill={color} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} />
              </g>
            );
          })}
        </svg>
      </div>
      <p aria-live="polite" className="mt-3 font-semibold">{miss !== null ? t('practice.tryAgain') : ''}</p>
      {solved.length === pairs.length && <Done text={t('practice.matched')} onDone={onDone} />}
    </div>
  );
}

function Timeline({ events, storageKey, onDone }: { events: [Pair, Pair][]; storageKey: string; onDone: () => void }) {
  const { t } = useTranslation();
  const pick = usePair();
  const [run, setRun] = useSaved(
    storageKey,
    () => ({ order: shuffled(events.length), placed: 0 }),
    (v) => v.order?.length === events.length,
  );
  const { order, placed } = run;
  const [miss, setMiss] = useState<number | null>(null);

  const choose = (i: number) => {
    if (i === placed) {
      setRun((r) => ({ ...r, placed: r.placed + 1 }));
      setMiss(null);
    } else setMiss(i);
  };

  return (
    <div>
      <ol className="space-y-2">
        {events.slice(0, placed).map(([when, what], i) => (
          <motion.li key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-2xl border-2 border-teal bg-white p-3">
            <span className="min-w-20 shrink-0 rounded-xl bg-teal-ink px-2 py-1.5 text-center text-sm font-extrabold text-white">{pick(when)}</span>
            <span className="font-semibold">{pick(what)}</span>
          </motion.li>
        ))}
      </ol>
      {placed < events.length ? (
        <>
          <p className="mb-2 mt-4 text-sm font-bold">{t('practice.nextEvent', { n: placed + 1 })}</p>
          <div className="space-y-2">
            {order.filter((i) => i >= placed).map((i) => (
              <motion.button key={i} type="button" data-event={i} onClick={() => choose(i)} animate={miss === i ? SHAKE : { x: 0 }} className={`block w-full min-h-12 rounded-2xl border-2 px-4 py-3 text-left font-semibold ${miss === i ? 'border-[#e5675a] bg-[#ffe9e6]' : 'border-transparent bg-white hover:border-brand/50'}`}>
                {pick(events[i]![1])}
              </motion.button>
            ))}
          </div>
          <p aria-live="polite" className="mt-3 font-semibold">{miss !== null ? t('practice.tryAgain') : ''}</p>
        </>
      ) : (
        <Done text={t('practice.ordered')} onDone={onDone} />
      )}
    </div>
  );
}
