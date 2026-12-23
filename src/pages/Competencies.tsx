import { AnimatePresence } from 'motion/react';
import { CircleCheck, Search, Sparkles, UserRound } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { QUIZ } from '../../shared/content/quiz';
import { SECTORS, sectorShort } from '../../shared/content/competencies';
import type { ApiErrorCode, Competency } from '../../shared/types';
import { CompetencyArt } from '../components/competencies/CompetencyArt';
import { DirectionQuiz } from '../components/competencies/DirectionQuiz';
import { CompetencyCard } from '../components/competencies/CompetencyCard';
import { JoinDialog } from '../components/competencies/JoinDialog';
import { ErrorState, Loading, Reveal } from '../components/ui';
import { useLang } from '../i18n';
import { api, errorCode } from '../lib/api';
import { pickText } from '../lib/competency';
import { useStore } from '../lib/store';

/** Вкладка «Компетенции»: записанному студенту сразу открывается страница его компетенции, каталог — по кнопке. */
export function CompetenciesEntry() {
  const { state } = useStore();
  if (state?.user.role === 'competitor' && state.competency) return <Navigate to={`/competencies/${state.competency.id}`} replace />;
  return <Navigate to="/competencies/all" replace />;
}

export default function Competencies() {
  const { t } = useTranslation();
  const { lang } = useLang();
  const { state } = useStore();
  const navigate = useNavigate();
  const guest = !state;
  const [list, setList] = useState<Competency[] | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [query, setQuery] = useState('');
  const [params] = useSearchParams();
  // с главной можно прийти сразу в нужную категорию: /competencies/all?category=…
  const [sector, setSector] = useState(params.get('category') ?? 'all');
  const [target, setTarget] = useState<Competency | null>(null);
  const [quiz, setQuiz] = useState(false);

  const load = useCallback(() => {
    setError(null);
    // гостю — открытый список без экспертов; вошедшему — полный
    (guest
      ? api.publicCompetencies().then((l) => l.map((p): Competency => ({ ...p, intro: { ru: '', kk: '' }, archived: false, experts: [], mine: false })))
      : api.competencies()
    ).then(setList, (e) => setError(errorCode(e)));
  }, [guest]);
  useEffect(load, [load]);

  const student = guest || state!.user.role === 'competitor';
  const chosen = state?.competency ?? null;
  const mine = list?.find((c) => c.mine) ?? null;
  // категории берутся из самих компетенций: появятся новые — появятся и фильтры
  const sectors = useMemo(() => {
    const present = new Set((list ?? []).map((c) => c.sector));
    const known = SECTORS.map((s) => s.id as string);
    return [...known.filter((id) => present.has(id)), ...[...present].filter((id) => !known.includes(id))];
  }, [list]);

  // гостю сначала нужен аккаунт, вошедший конкурсант сразу записывается
  const choose = (item: Competency) => (guest ? navigate(`/auth?next=${encodeURIComponent(`/competencies/${item.id}`)}`) : setTarget(item));

  if (error) return <ErrorState code={error} onRetry={load} />;
  if (!list) return <Loading />;

  const active = sectors.includes(sector) ? sector : 'all';
  const needle = query.trim().toLowerCase();
  const shown = list.filter(
    (c) =>
      (active === 'all' || c.sector === active) &&
      (!needle || `${c.name.ru} ${c.name.kk} ${c.short.ru} ${c.short.kk}`.toLowerCase().includes(needle)),
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-extrabold sm:text-4xl">{t('competencies.title')}</h1>
        <p className="mt-1 text-lg text-muted">{t('competencies.lead')}</p>
      </header>

      {guest && (
        <Reveal className="card flex flex-wrap items-center justify-between gap-3 bg-gradient-to-br from-white to-[#eef2ff] p-5">
          <p className="max-w-3xl font-semibold">{t('competencies.guestHint')}</p>
          <Link to="/auth?next=%2Fcompetencies%2Fall" className="btn btn-primary">{t('competencies.guestJoin')}</Link>
        </Reveal>
      )}

      {!guest && student && !chosen && (
        <Reveal className="card bg-gradient-to-br from-white to-[#fff3e4] p-5">
          <h2 className="text-xl font-extrabold">{t('competencies.startTitle')}</h2>
          <p className="mt-1 max-w-3xl">{t('competencies.startText')}</p>
        </Reveal>
      )}

      {/* тест нужен тем, кто ещё выбирает: гостю и конкурсанту без компетенции */}
      {student && !chosen && (
        <Reveal className="card flex flex-wrap items-center gap-4 bg-gradient-to-br from-[#eef3ff] to-[#e6faf7] p-5">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-brand-strong shadow-card"><Sparkles size={24} aria-hidden /></span>
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="text-lg font-extrabold">{t('competencies.quiz.cta')}</h2>
            <p className="text-muted">{t('competencies.quiz.ctaText', { n: QUIZ.length })}</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setQuiz(true)}>{t('competencies.quiz.start')}</button>
        </Reveal>
      )}

      {mine && (
        <Reveal>
          <section aria-label={t('competencies.mine')} className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#eef2ff] via-[#dceaff] to-[#e6defc] shadow-card">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4 p-5 sm:px-7 sm:py-5">
              <div className="relative z-10 min-w-0 flex-1 basis-72 space-y-2">
                <p className="text-sm font-bold uppercase tracking-wide text-teal-ink">{t('competencies.mine')}</p>
                <h2 className="text-2xl font-extrabold leading-tight">{pickText(mine.name, lang)}</h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="flex items-center gap-1.5 text-ink/80">
                    <UserRound size={16} aria-hidden />
                    <span>
                      <span className="font-semibold">{t('competencies.expertLabel')}: </span>
                      {mine.experts.length ? mine.experts.map((e) => e.fullName).join(', ') : t('competencies.noExperts')}
                    </span>
                  </p>
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-[#d9f5ec] px-3 py-1 text-sm font-extrabold text-[#0b7a5b]">
                    <CircleCheck size={16} aria-hidden />{t('competencies.joinedShort')}
                  </p>
                </div>
              </div>
              <CompetencyArt className="hidden h-28 w-56 shrink-0 sm:block" />
              <Link to={`/competencies/${mine.id}`} className="btn btn-primary relative z-10">{t('competencies.openMine')}</Link>
            </div>
          </section>
        </Reveal>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <label className="relative block w-full sm:w-64">
          <span className="sr-only">{t('competencies.search')}</span>
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input className="field !min-h-11 !pl-11" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('competencies.search')} />
        </label>
        <div role="group" aria-label={t('competencies.filters')} className="-mx-1 flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 pb-1">
          {[{ id: 'all', label: t('competencies.all') }, ...sectors.map((id) => ({ id, label: sectorShort(id)[lang] }))].map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={active === f.id}
              onClick={() => setSector(f.id)}
              className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition-colors duration-200 ${
                active === f.id ? 'bg-brand-strong text-white shadow-btn' : 'bg-white text-ink shadow-card hover:bg-[#eaf0ff]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p role="status" className="ml-auto whitespace-nowrap text-sm font-semibold text-muted">{t('competencies.shown', { n: shown.length })}</p>
      </div>

      {!shown.length && <p className="text-muted">{t('competencies.noResults')}</p>}
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {shown.map((c, i) => <CompetencyCard
              key={c.id}
              item={c}
              index={i}
              canChoose={student}
              hideExperts={guest}
              switching={Boolean(chosen)}
              onChoose={choose}
            />)}
        </AnimatePresence>
      </ul>

      <JoinDialog target={target} current={chosen} onClose={() => setTarget(null)} />
      <DirectionQuiz
        open={quiz}
        onClose={() => setQuiz(false)}
        // подбираем только из тех, куда сейчас можно записаться
        list={list.filter((c) => c.enrollmentOpen && !c.archived)}
        canChoose={student}
        onChoose={choose}
      />
    </div>
  );
}
