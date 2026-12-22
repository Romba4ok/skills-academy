/** Аналитика администратора: только просмотр и выгрузка. */
import { motion } from 'motion/react';
import { Award, BookOpen, ClipboardCheck, Download, GraduationCap, UsersRound, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useSearchParams } from 'react-router';
import { TIME_ZONE, seasonYear } from '../../shared/config';
import { lessonById } from '../../shared/content/lessons';
import { PEOPLE_STATUSES, type ModuleStats, type Stats, type StatsRole, type Totals } from '../../shared/stats';
import { ROLES, isRole, type ApiErrorCode, type Role } from '../../shared/types';
import { BLUE, Count, Donut, Funnel, PEACH, TEAL, Trend, VIOLET } from '../components/admin/charts';
import { ExamList, LearningList } from '../components/admin/Lists';
import { People } from '../components/admin/People';
import { PersonCard } from '../components/admin/PersonCard';
import { ErrorState, Loading } from '../components/ui';
import { useLang } from '../i18n';
import { api, errorCode } from '../lib/api';
import { download, toCsv, type Row } from '../lib/report';

export type Section = 'overview' | 'learning' | 'exams' | 'certificates' | 'people';

const PERIODS = ['7', '30', '90', '365', 'all', 'custom'] as const;
type Period = (typeof PERIODS)[number];

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const daysAgo = (n: number) => {
  const date = new Date(`${today()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - n);
  return date.toISOString().slice(0, 10);
};
const short = (day: string, unit: Stats['unit']) => {
  const [y = '', m, d] = day.split('-');
  return unit === 'month' ? `${m}.${y.slice(2)}` : `${d}.${m}`;
};

/** Фильтры живут в адресе, поэтому сохраняются при переходе между разделами. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('period');
  const period: Period = PERIODS.find((p) => p === raw) ?? '30';
  const rawRole = params.get('role');
  const role: StatsRole = isRole(rawRole) ? rawRole : 'all';
  const custom = { from: params.get('from') ?? '', to: params.get('to') ?? '' };
  const { from, to } = period === 'custom' ? custom : period === 'all' ? { from: '', to: '' } : { from: daysAgo(Number(period) - 1), to: today() };
  const status = PEOPLE_STATUSES.find((s) => s === params.get('status')) ?? 'all';
  const person = params.get('person');
  const set = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(values)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  return { period, role, from, to, status, person, set };
}

export default function Dashboard({ section }: { section: Section }) {
  const { t } = useTranslation();
  const { pick } = useLang();
  const filters = useFilters();
  const { from, to, role, period } = filters;
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [reload, setReload] = useState(0);
  const invalid = Boolean(from && to && from > to);

  useEffect(() => {
    // списку участников сводные цифры не нужны
    if (invalid || section === 'people') return;
    let stale = false;
    setError(null);
    api.adminStats({ from, to, role }).then(
      (value) => !stale && setStats(value),
      (e) => !stale && setError(errorCode(e)),
    );
    return () => {
      stale = true;
    };
  }, [from, to, role, invalid, reload, section]);

  const roles: readonly Role[] = role === 'all' ? ROLES : [role];

  function exportReport() {
    if (!stats) return;
    const metrics = ['started', 'completed', 'passed', 'certificates', 'average', 'attempts'] as const;
    const rows: Row[] = [
      [t('stats.title')],
      [t('stats.period'), from || '…', to || today()],
      [t('stats.role'), role === 'all' ? t('stats.allRoles') : t(`roles.${role}`)],
      [],
      [t('stats.metric'), t('stats.total'), ...roles.map((r) => t(`roles.${r}`))],
      ...metrics.map((m): Row => [t(`stats.${m}`), stats.totals[m], ...roles.map((r) => stats.byRole[r][m])]),
      [],
      [t('stats.funnel')],
      [t('stats.started'), stats.funnel.started],
      [t('stats.completed'), stats.funnel.completed],
      [t('stats.passed'), stats.funnel.passed],
      [t('stats.certificates'), stats.funnel.certified],
      [],
      [t('stats.dynamics')],
      [t('stats.date'), t('stats.started'), t('stats.completed'), t('stats.passed'), t('stats.certificates')],
      ...stats.series.map((p): Row => [p.date, p.started, p.completed, p.passed, p.certificates]),
      [],
      [t('stats.modules')],
      [t('stats.role'), t('stats.module'), t('stats.learners'), t('stats.lessonPassed'), t('stats.averagePercent'), t('stats.tries')],
      ...stats.modules.map((m): Row => {
        const lesson = lessonById(m.lessonId);
        return [t(`roles.${m.role}`), lesson ? pick(lesson.title) : m.lessonId, m.learners, m.passed, m.average, m.tries];
      }),
    ];
    download(`skills-academy-statistics-${today()}.csv`, toCsv(rows));
  }

  const open = (userId: string) => filters.set({ person: userId });
  if (filters.person) return <PersonCard id={filters.person} onBack={() => filters.set({ person: '' })} />;

  return (
    <div className="space-y-4">
      <header className="relative -mt-2 overflow-hidden pt-2">
        <Peaks />
        <h1 className="relative text-3xl font-extrabold sm:text-4xl">{t(`stats.titles.${section}`)}</h1>
        <p className="relative mt-1 text-sm text-muted">WorldSkills • {seasonYear()}</p>
        <div className="relative mt-4 flex flex-wrap items-end justify-end gap-3">
          <label className="w-full sm:w-60">
            <span className="sr-only">{t('stats.period')}</span>
            <select className="field" data-period value={period} onChange={(e) => filters.set({ period: e.target.value, from: from || daysAgo(29), to: to || today() })}>
              {PERIODS.map((p) => <option key={p} value={p}>{t(`stats.periods.d${p}`)}</option>)}
            </select>
          </label>
          {period === 'custom' && (
            <>
              <label className="flex-1 sm:flex-none">
                <span className="block text-xs font-bold text-muted">{t('stats.from')}</span>
                <input className="field" type="date" data-from value={from} max={to || undefined} onChange={(e) => filters.set({ from: e.target.value })} />
              </label>
              <label className="flex-1 sm:flex-none">
                <span className="block text-xs font-bold text-muted">{t('stats.to')}</span>
                <input className="field" type="date" data-to value={to} min={from || undefined} onChange={(e) => filters.set({ to: e.target.value })} />
              </label>
            </>
          )}
          <label className="w-full sm:w-60">
            <span className="sr-only">{t('stats.role')}</span>
            <select className="field" data-role value={role} onChange={(e) => filters.set({ role: e.target.value })}>
              <option value="all">{t('stats.allRoles')}</option>
              {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
            </select>
          </label>
          {section !== 'people' && (
            <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={exportReport} disabled={!stats || invalid}>
              <Download size={18} aria-hidden />{t('stats.export')}
            </button>
          )}
        </div>
      </header>

      {invalid && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t('stats.badRange')}</p>}
      {section === 'people' ? (
        !invalid && <People filter={{ from, to, role }} status={filters.status} onStatus={(s) => filters.set({ status: s })} onOpen={open} />
      ) : (
        <>
          {error && <ErrorState code={error} onRetry={() => setReload((n) => n + 1)} />}
          {!stats && !error && <Loading />}
          {stats && (
            <Body
              section={section}
              stats={stats}
              roles={roles}
              list={section === 'learning' ? (
                <LearningList filter={{ from, to, role }} onOpen={open} />
              ) : section === 'exams' ? (
                <ExamList filter={{ from, to, role }} onOpen={open} />
              ) : null}
            />
          )}
          {section === 'certificates' && !invalid && (
            <>
              <h2 className="pt-2 text-xl font-extrabold">{t('people.certified')}</h2>
              <People filter={{ from, to, role }} status="certified" onOpen={open} openCertificate />
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Широкая гряда со снежными вершинами для шапки, как на макете. */
function Peaks() {
  return (
    <svg viewBox="0 0 640 100" preserveAspectRatio="xMaxYMin meet" className="pointer-events-none absolute right-0 top-0 h-24 w-full max-sm:opacity-40" aria-hidden>
      <defs>
        <linearGradient id="peaks" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6f9cf5" stopOpacity=".75" />
          <stop offset="1" stopColor="#cfdcff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 100 90 70l45 8 75-34 40 20 95-60 52 46 33-16 62 34 58-46 90 62v16Z" fill="url(#peaks)" />
      <path d="m345 4 24 21-11-3-8 9-9-8-13 9Zm185 22 25 17-12-2-7 7-8-7-12 6ZM210 44l20 10-13 1-7 6-8-6-9 3Z" fill="#fff" />
    </svg>
  );
}

function Panel({ title, children, className = '', index = 0 }: { title?: string; children: ReactNode; className?: string; index?: number }) {
  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: index * 0.06 }} className={`card min-w-0 p-5 ${className}`}>
      {title && <h2 className="mb-4 text-xl font-extrabold">{title}</h2>}
      {children}
    </motion.section>
  );
}

const CARDS: Record<'started' | 'completed' | 'passed' | 'certificates', { icon: LucideIcon; color: string; tile: string }> = {
  started: { icon: BookOpen, color: BLUE, tile: 'bg-[#e3edff] text-[#2458e8]' },
  completed: { icon: GraduationCap, color: TEAL, tile: 'bg-[#dcf7f3] text-[#06807a]' },
  passed: { icon: ClipboardCheck, color: VIOLET, tile: 'bg-[#eeebff] text-[#6a4fe0]' },
  certificates: { icon: Award, color: PEACH, tile: 'bg-[#fff0dc] text-[#c46a10]' },
};

/** Карточка ведёт к списку тех, кто в ней посчитан. */
function Cards({ totals, keys }: { totals: Totals; keys: (keyof typeof CARDS)[] }) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const link = (status: string) => {
    const params = new URLSearchParams(search);
    params.set('status', status);
    return `/admin/people?${params}`;
  };
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {keys.map((key, i) => {
        const { icon: Icon, color, tile } = CARDS[key];
        return (
          <Link key={key} to={link(key === 'certificates' ? 'certified' : key)} className="card-hover block rounded-3xl">
          <Panel index={i} className="relative h-full overflow-hidden !p-4">
            <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="pointer-events-none absolute bottom-0 right-0 h-2/3 w-1/2" aria-hidden>
              <path d="M0 40C30 36 45 30 62 20S88 4 100 6V40Z" fill={color} opacity=".22" />
            </svg>
            <div className="relative flex flex-wrap items-center gap-3">
              <span className={`grid size-14 shrink-0 place-items-center rounded-2xl ${tile}`}><Icon size={28} aria-hidden /></span>
              <div>
                <p className="text-sm font-bold">{t(`stats.${key}`)}</p>
                <p className="text-4xl font-extrabold leading-none" data-card={key}><Count value={totals[key]} /></p>
              </div>
            </div>
          </Panel>
          </Link>
        );
      })}
    </div>
  );
}

function Strip({ totals }: { totals: Totals }) {
  const { t } = useTranslation();
  return (
    <Panel index={2} className="flex flex-wrap items-center gap-x-10 gap-y-2 !py-4">
      <p className="font-semibold">{t('stats.average')} <span className="ml-2 text-3xl font-extrabold text-brand-strong" data-card="average"><Count value={totals.average} suffix="%" /></span></p>
      <p className="font-semibold">{t('stats.attempts')} <span className="ml-2 text-3xl font-extrabold text-teal-ink" data-card="attempts"><Count value={totals.attempts} /></span></p>
    </Panel>
  );
}

function Body({ section, stats, roles, list }: { section: Section; stats: Stats; roles: readonly Role[]; list: ReactNode }) {
  const { t } = useTranslation();
  const series = stats.series.map((p) => ({ ...p, label: short(p.date, stats.unit) }));
  const line = (key: 'started' | 'completed' | 'passed' | 'certificates') => ({ key, name: t(`stats.lines.${key}`), color: CARDS[key].color });

  const byRole = (metric: 'started' | 'certificates') => {
    const slices = roles.map((r) => ({ name: t(`roles.${r}`), value: stats.byRole[r][metric], color: r === 'competitor' ? BLUE : TEAL }));
    const sum = slices.reduce((n, s) => n + s.value, 0);
    return (
      <>
        <Donut slices={slices} center={stats.totals[metric]} caption={t(metric === 'started' ? 'stats.people' : 'stats.owners')} />
        {sum > stats.totals[metric] && <p className="mt-3 text-center text-xs text-muted">{t('stats.both')}</p>}
      </>
    );
  };

  const funnel = (
    <Funnel
      stages={[
        { label: t('stats.started'), value: stats.funnel.started, color: BLUE },
        { label: t('stats.completed'), value: stats.funnel.completed, color: TEAL },
        { label: t('stats.passed'), value: stats.funnel.passed, color: VIOLET },
        { label: t('stats.certified'), value: stats.funnel.certified, color: PEACH },
      ]}
    />
  );
  const funnelNote = <p className="mt-4 text-xs text-muted">{t('stats.funnelNote')}</p>;

  if (section === 'learning') {
    return (
      <>
        <Cards totals={stats.totals} keys={['started', 'completed']} />
        {list}
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title={t('stats.dynamics')} index={3}><Trend data={series} lines={[line('started'), line('completed')]} /></Panel>
          <Panel title={t('stats.funnel')} index={4}>{funnel}{funnelNote}</Panel>
        </div>
        {roles.map((r) => <Modules key={r} role={r} items={stats.modules.filter((m) => m.role === r)} />)}
      </>
    );
  }

  if (section === 'exams') {
    return (
      <>
        <Cards totals={stats.totals} keys={['passed', 'certificates']} />
        <Strip totals={stats.totals} />
        {list}
        <Panel title={t('stats.compare')} index={3}><Comparison stats={stats} roles={roles} /></Panel>
        <Panel title={t('stats.examDynamics')} index={4}><Trend data={series} lines={[line('passed')]} /></Panel>
      </>
    );
  }

  if (section === 'certificates') {
    return (
      <>
        <Cards totals={stats.totals} keys={['passed', 'certificates']} />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Panel title={t('stats.certificateDynamics')} index={3}><Trend data={series} lines={[line('certificates')]} /></Panel>
          <Panel title={t('stats.byRole')} index={4}>{byRole('certificates')}</Panel>
        </div>
      </>
    );
  }

  return (
    <>
      <Cards totals={stats.totals} keys={['started', 'completed', 'passed', 'certificates']} />
      <Strip totals={stats.totals} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title={t('stats.dynamics')} index={3}><Trend data={series} lines={[line('started'), line('completed')]} /></Panel>
        <Panel title={t('stats.byRole')} index={4}>{byRole('started')}</Panel>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={t('stats.funnel')} index={5}>{funnel}{funnelNote}</Panel>
        <Panel title={t('stats.examResults')} index={6}>
          <table className="w-full overflow-hidden rounded-2xl text-center">
            <thead className="bg-[#e8efff] text-sm">
              <tr><th className="p-3 text-left">{t('stats.role')}</th><th className="p-3">{t('stats.score')}</th><th className="p-3">{t('stats.lines.passed')}</th></tr>
            </thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r} data-result={r} className="border-t border-line">
                  <th scope="row" className="p-3 text-left font-semibold">
                    <UsersRound size={22} className={`mr-2 inline ${r === 'competitor' ? 'text-brand' : 'text-teal-ink'}`} aria-hidden />
                    {t(`roles.${r}`)}
                  </th>
                  <td className="p-3 text-lg font-extrabold">{stats.byRole[r].average === null ? '—' : `${stats.byRole[r].average}%`}</td>
                  <td className="p-3 text-lg font-extrabold">{stats.byRole[r].passed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
      <p className="text-xs text-muted">{t('stats.note')}</p>
    </>
  );
}

function Comparison({ stats, roles }: { stats: Stats; roles: readonly Role[] }) {
  const { t } = useTranslation();
  const metrics = ['started', 'completed', 'passed', 'certificates', 'average', 'attempts'] as const;
  return (
    <table className="w-full text-center">
      <thead className="bg-[#e8efff] text-sm">
        <tr>
          <th className="p-3 text-left">{t('stats.metric')}</th>
          {roles.map((r) => <th key={r} className="p-3">{t(`roles.${r}`)}</th>)}
        </tr>
      </thead>
      <tbody>
        {metrics.map((m) => (
          <tr key={m} className="border-t border-line">
            <th scope="row" className="p-3 text-left font-semibold">{t(`stats.${m}`)}</th>
            {roles.map((r) => (
              <td key={r} className="p-3 text-lg font-extrabold">
                {stats.byRole[r][m] === null ? '—' : `${stats.byRole[r][m]}${m === 'average' ? '%' : ''}`}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Modules({ role, items }: { role: Role; items: ModuleStats[] }) {
  const { t } = useTranslation();
  const { pick } = useLang();
  return (
    <Panel title={`${t('stats.modules')}: ${t(`roles.${role}`)}`} index={5}>
      <ol className="space-y-3">
        {items.map((m) => {
          const lesson = lessonById(m.lessonId);
          const share = m.learners ? Math.round((m.passed * 100) / m.learners) : 0;
          return (
            <li key={m.lessonId} data-module={`${role}:${m.lessonId}`} className="rounded-2xl bg-[#f3f6ff] p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-bold">{lesson ? pick(lesson.title) : m.lessonId}</span>
                <span className="text-sm">
                  {t('stats.moduleLine', { passed: m.passed, learners: m.learners, tries: m.tries })}
                  {m.average !== null && ` · ${t('stats.average')}: ${m.average}%`}
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#e2e8f7]" role="progressbar" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100} aria-label={lesson ? pick(lesson.title) : m.lessonId}>
                <motion.div className="h-full rounded-full bg-gradient-to-r from-brand to-teal" initial={{ width: 0 }} animate={{ width: `${share}%` }} transition={{ duration: 0.6 }} />
              </div>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
