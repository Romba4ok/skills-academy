/** Списки на вкладках: кто начал и закончил обучение, кто и с каким результатом сдавал экзамен. */
import { Download } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { percentOf, TIME_ZONE } from '../../../shared/config';
import type { ExamRecord, Person, StatsRole } from '../../../shared/stats';
import { download, toCsv, type Row } from '../../lib/report';
import { ErrorState, Loading } from '../ui';
import { usePeople } from './usePeople';

interface Props {
  filter: { from: string; to: string; role: StatsRole };
  onOpen: (userId: string) => void;
}

const PAGE = 20;
const tag = 'rounded-full px-3 py-1 text-xs font-bold';
const GOOD = 'bg-[#dcf7f3] text-teal-ink';
const BAD = 'bg-[#ffe9e6] text-[#a3261b]';
const OPEN = 'bg-[#e4ecff] text-brand-strong';

/** 2026-04-02 → 02.04.2026 */
const day = (value: string) => value.split('-').reverse().join('.');
const moment = new Intl.DateTimeFormat('ru-RU', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const time = (iso: string) => moment.format(new Date(iso));

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="min-w-32">
      <span className="block text-xs text-muted">{label}</span>
      <span className="block text-sm font-bold">{children}</span>
    </span>
  );
}

function Name({ person, onOpen }: { person: Person; onOpen: Props['onOpen'] }) {
  const { t } = useTranslation();
  return (
    <button type="button" onClick={() => onOpen(person.userId)} className="min-w-52 flex-1 text-left">
      <strong className="block leading-snug underline-offset-4 hover:underline">{person.fullName}</strong>
      <span className="block break-all text-sm text-muted">{person.login}{person.role ? ` · ${t(`roles.${person.role}`)}` : ''}</span>
    </button>
  );
}

interface ListProps<T, K extends string> {
  title: string;
  items: T[];
  chips: Record<K, (item: T) => boolean>;
  label: (chip: K) => string;
  csv: { name: string; head: Row; row: (item: T) => Row };
  children: (item: T) => ReactNode;
  id: (item: T) => string;
  kind: 'learner' | 'attempt';
}

function List<T, K extends string>({ title, items, chips, label, csv, children, id, kind }: ListProps<T, K>) {
  const { t } = useTranslation();
  const keys = Object.keys(chips) as K[];
  const [chip, setChip] = useState<K>(keys[0]!);
  const [limit, setLimit] = useState(PAGE);
  const shown = items.filter(chips[chip]);

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold">{title}</h2>
        <button type="button" className="btn btn-ghost !min-h-10 !py-2" disabled={!shown.length} onClick={() => download(csv.name, toCsv([csv.head, ...shown.map(csv.row)]))}>
          <Download size={17} aria-hidden />{t('people.export')}
        </button>
      </div>
      <div role="group" aria-label={title} className="mt-3 flex flex-wrap gap-2">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            data-chip={k}
            aria-pressed={k === chip}
            onClick={() => { setChip(k); setLimit(PAGE); }}
            className={`min-h-10 rounded-2xl px-4 text-sm font-bold ${k === chip ? 'bg-brand-strong text-white' : 'bg-[#eef3ff] hover:bg-[#e0e9ff]'}`}
          >
            {label(k)} · {items.filter(chips[k]).length}
          </button>
        ))}
      </div>
      {!shown.length && <p className="mt-3 text-muted">{t('people.empty')}</p>}
      <ul className="mt-3 space-y-2">
        {shown.slice(0, limit).map((item) => (
          <li key={id(item)} {...{ [`data-${kind}`]: id(item) }} className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-[#f3f6ff] p-3">
            {children(item)}
          </li>
        ))}
      </ul>
      {shown.length > limit && (
        <button type="button" className="btn btn-ghost mt-3 w-full" onClick={() => setLimit((n) => n + PAGE)}>
          {t('people.more')}
        </button>
      )}
    </section>
  );
}

export function LearningList({ filter, onOpen }: Props) {
  const { t } = useTranslation();
  const { people, error, retry } = usePeople(filter);
  if (error) return <ErrorState code={error} onRetry={retry} />;
  if (!people) return <Loading />;

  const items = people
    .filter((p) => p.flags.started || p.flags.completed)
    .sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? ''));
  const finish = (p: Person) => (p.completedAt ? day(p.completedAt) : t('people.stillStudying'));

  return (
    <List
      kind="learner"
      title={t('people.learningList')}
      items={items}
      id={(p) => `${p.login}:${p.role}`}
      chips={{ all: () => true, finished: (p) => p.completedAt !== null, studying: (p) => p.completedAt === null }}
      label={(k) => t(`people.learningChips.${k}`)}
      csv={{
        name: 'skills-academy-learning.csv',
        head: [t('people.name'), t('people.login'), t('stats.role'), t('people.start'), t('people.finish'), t('people.lessons')],
        row: (p) => [p.fullName, p.login, p.role ? t(`roles.${p.role}`) : '', p.startedAt ? day(p.startedAt) : '', finish(p), `${p.lessonsDone}/${p.lessonsTotal}`],
      }}
    >
      {(p) => (
        <>
          <Name person={p} onOpen={onOpen} />
          <Cell label={t('people.start')}>{p.startedAt ? day(p.startedAt) : '—'}</Cell>
          <Cell label={t('people.finish')}>{finish(p)}</Cell>
          <span className={`${tag} ${p.completedAt ? GOOD : OPEN}`}>{t('people.lessons')}: {p.lessonsDone}/{p.lessonsTotal}</span>
        </>
      )}
    </List>
  );
}

export function ExamList({ filter, onOpen }: Props) {
  const { t } = useTranslation();
  const { people, error, retry } = usePeople(filter);
  if (error) return <ErrorState code={error} onRetry={retry} />;
  if (!people) return <Loading />;

  const items = people
    .flatMap((person) => person.exams.map((exam) => ({ person, exam })))
    .sort((a, b) => b.exam.startedAt.localeCompare(a.exam.startedAt));
  const state = (e: ExamRecord) => (!e.finishedAt ? 'open' : e.passed ? 'passed' : 'failed');
  const result = (e: ExamRecord) =>
    e.finishedAt ? t('people.score', { correct: e.correct, total: e.total, percent: percentOf(e.correct ?? 0, e.total) }) : '—';

  return (
    <List
      kind="attempt"
      title={t('people.examList')}
      items={items}
      id={({ person, exam }) => `${person.login}:${exam.startedAt}`}
      chips={{ all: () => true, passed: ({ exam }) => state(exam) === 'passed', failed: ({ exam }) => state(exam) === 'failed', open: ({ exam }) => state(exam) === 'open' }}
      label={(k) => t(`people.examChips.${k}`)}
      csv={{
        name: 'skills-academy-exams.csv',
        head: [t('people.name'), t('people.login'), t('stats.role'), t('people.start'), t('people.finish'), t('people.result'), t('people.exam')],
        row: ({ person, exam }) => [
          person.fullName,
          person.login,
          person.role ? t(`roles.${person.role}`) : '',
          time(exam.startedAt),
          exam.finishedAt ? time(exam.finishedAt) : '',
          result(exam),
          t(`people.examState.${state(exam)}`),
        ],
      }}
    >
      {({ person, exam }) => (
        <>
          <Name person={person} onOpen={onOpen} />
          <Cell label={t('people.start')}>{time(exam.startedAt)}</Cell>
          <Cell label={t('people.finish')}>{exam.finishedAt ? time(exam.finishedAt) : '—'}</Cell>
          <Cell label={t('people.result')}>{result(exam)}</Cell>
          <span className={`${tag} ${{ passed: GOOD, failed: BAD, open: OPEN }[state(exam)]}`}>{t(`people.examState.${state(exam)}`)}</span>
        </>
      )}
    </List>
  );
}
