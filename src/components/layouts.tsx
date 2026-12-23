import { AnimatePresence, motion } from 'motion/react';
import { BookOpenText, Compass, GraduationCap, House, LogIn, Menu, UserRound, UsersRound, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router';
import { EXCELLENT_PERCENT } from '../../shared/config';
import type { AchievementKey } from '../../shared/types';
import { useStore } from '../lib/store';
import { AdminShell } from './admin/AdminShell';
import { Badge, Mountains } from './art';
import { Brand, ErrorState, LangSwitch, Loading } from './ui';

/** Курс, итоговый экзамен и сертификат — один пункт меню, внутри него вкладки. */
const LEARNING = ['/course', '/exam', '/certificate'] as const;
const LEARNING_KEYS = { '/course': 'course', '/exam': 'exam', '/certificate': 'certificate' } as const;
const inLearning = (pathname: string) => LEARNING.some((p) => pathname === p || pathname.startsWith(`${p}/`));

const NAV = [
  { to: '/', key: 'home', icon: House },
  { to: '/course', key: 'training', icon: GraduationCap },
  { to: '/rules', key: 'rules', icon: BookOpenText },
  { to: '/competencies', key: 'competencies', icon: Compass },
  { to: '/expert', key: 'expert', icon: UsersRound },
  { to: '/profile', key: 'profile', icon: UserRound },
] as const;

/** Конкурсанту видны компетенции, эксперту, закреплённому за компетенцией, — его панель. */
function visibleNav(state: ReturnType<typeof useStore>['state'], limited: boolean) {
  const user = state?.user;
  return NAV.filter(({ key }) => {
    if (limited) return key === 'competencies' || key === 'profile';
    if (key === 'competencies') return user?.role === 'competitor';
    if (key === 'expert') return user?.role === 'expert' && Boolean(state?.expertOf.length);
    return true;
  });
}

function SideLinks({ onClick, limited }: { onClick?: () => void; limited: boolean }) {
  const { t } = useTranslation();
  const { state } = useStore();
  const { pathname } = useLocation();
  return (
    <ul className="space-y-1.5">
      {visibleNav(state, limited).map(({ to, key, icon: Icon }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={to === '/'}
            onClick={onClick}
            className={({ isActive }) =>
              `flex min-h-12 items-center gap-3 rounded-2xl px-4 py-2 font-semibold leading-tight transition-colors ${
                isActive || (to === '/course' && inLearning(pathname)) ? 'bg-brand-strong text-white shadow-btn' : 'text-ink hover:bg-[#eaf0ff]'
              }`
            }
          >
            <Icon size={21} aria-hidden className="shrink-0" />
            {t(`nav.${key === 'competencies' && state?.competency ? 'expert' : key}`)}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

/** Вкладки внутри «Моего курса»; на страницах уроков их нет, там своя навигация. */
function LearningTabs() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  if (!LEARNING.some((p) => pathname === p)) return null;
  return (
    <nav aria-label={t('nav.training')} className="mb-5 flex flex-wrap gap-2">
      {LEARNING.map((to) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) => `btn !min-h-11 !py-2 ${isActive ? 'btn-primary' : 'btn-ghost'}`}
        >
          {t(`nav.${LEARNING_KEYS[to]}`)}
        </NavLink>
      ))}
    </nav>
  );
}

function SkipLink() {
  const { t } = useTranslation();
  return (
    <a href="#main" className="sr-only z-50 rounded-xl bg-white px-4 py-3 font-bold shadow-lift focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
      {t('nav.skip')}
    </a>
  );
}

function Page() {
  const { pathname } = useLocation();
  return (
    <motion.div key={pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}>
      <Outlet />
    </motion.div>
  );
}

export function AppShell({ limited = false }: { limited?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  return (
    <div className="min-h-screen lg:pl-64">
      <SkipLink />
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col overflow-y-auto border-r border-line bg-white/90 lg:flex">
        <div className="px-4 pb-5 pt-6"><Brand stacked /></div>
        <nav aria-label={t('nav.main')} className="px-3"><SideLinks limited={limited} /></nav>
        <Mountains className="pointer-events-none mt-auto h-44 min-h-24 w-full shrink" />
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-white/90 px-4 py-2.5 backdrop-blur lg:hidden">
        <Brand />
        <button type="button" onClick={() => setOpen(true)} aria-label={t('nav.menu')} aria-expanded={open} className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#eaf0ff]">
          <Menu aria-hidden />
        </button>
      </header>
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-label={t('nav.menu')} className="ml-auto mr-0 h-dvh max-h-none w-[min(84vw,320px)] bg-white p-4 text-ink">
        <div className="mb-4 flex items-center justify-between">
          <LangSwitch />
          <button type="button" onClick={() => setOpen(false)} aria-label={t('nav.close')} className="grid size-11 place-items-center rounded-xl bg-[#eaf0ff]">
            <X aria-hidden />
          </button>
        </div>
        <nav aria-label={t('nav.main')}><SideLinks limited={limited} onClick={() => setOpen(false)} /></nav>
      </dialog>

      <div className="mx-auto max-w-[1240px] px-4 pb-16 pt-4 sm:px-6 lg:px-8">
        <div className="mb-3 hidden justify-end lg:flex"><LangSwitch /></div>
        <main id="main">
          {!limited && <LearningTabs />}
          <Page />
        </main>
      </div>
    </div>
  );
}

export function PublicLayout({ padded = false }: { padded?: boolean } = {}) {
  const { t } = useTranslation();
  const { state } = useStore();
  const { pathname } = useLocation();
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-xl px-2.5 py-2.5 font-semibold sm:px-4 ${isActive ? 'bg-[#e4ecff] text-brand-strong' : 'hover:bg-[#eef3ff]'}`;
  // проверка сертификата по ссылке доступна всем, остальной сайт администратору не нужен
  if (state?.user.isAdmin && !pathname.startsWith('/verify/')) return <Navigate to="/admin" replace />;
  return (
    <div className="min-h-screen">
      <SkipLink />
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Brand />
          <nav aria-label={t('nav.main')} className="order-3 flex w-full flex-wrap justify-center gap-0.5 text-sm sm:gap-1 md:order-none md:w-auto md:text-base">
            <NavLink to="/" end className={link}>{t('nav.home')}</NavLink>
            <NavLink to="/course" className={link}>{t('nav.training')}</NavLink>
            <NavLink to="/rules" className={link}>{t('nav.rules')}</NavLink>
            <NavLink to="/competencies/all" className={link}>{t('nav.competencies')}</NavLink>
          </nav>
          <div className="flex items-center gap-3">
            <LangSwitch />
            <Link to={state ? '/course' : '/auth?mode=login'} className="btn btn-primary !hidden sm:!inline-flex">
              {state ? t(state.user.role ? 'landing.resume' : 'nav.start') : <><LogIn size={18} aria-hidden />{t('nav.login')}</>}
            </Link>
          </div>
        </div>
      </header>
      {/* у страниц-справочников своих полей нет, как в кабинете, поэтому поля задаёт оболочка */}
      <main id="main" className={padded ? 'mx-auto max-w-[1240px] px-4 pb-8 pt-6 sm:px-6 lg:px-8' : undefined}><Page /></main>
      <Footer />
    </div>
  );
}

function Footer() {
  const { t } = useTranslation();
  const { state } = useStore();
  return (
    <footer className="mx-auto max-w-[1240px] px-4 py-10 text-center text-sm text-muted sm:px-6">
      {!state && <Link to="/auth?mode=login" className="mb-3 inline-block font-bold text-brand-strong sm:hidden">{t('nav.login')}</Link>}
      <p>{t('landing.footer')}</p>
    </footer>
  );
}

/** Гость видит справочник в публичной шапке, студент — в личном кабинете. */
export function AutoLayout() {
  const { state, loading } = useStore();
  if (loading) return <Loading />;
  if (state?.user.isAdmin) return <Navigate to="/admin" replace />;
  return state ? <AppShell /> : <PublicLayout />;
}

/** Каталог и страницы компетенций можно смотреть без входа; записаться может только вошедший конкурсант. */
export function OpenOrAuth() {
  const { state, loading } = useStore();
  if (loading) return <Loading />;
  return state ? <RequireAuth /> : <PublicLayout padded />;
}

export function RequireAuth({ admin = false }: { admin?: boolean }) {
  const { state, loading, error, refresh } = useStore();
  const location = useLocation();
  if (loading) return <Loading />;
  if (!state && error) return <ErrorState code={error} onRetry={() => void refresh()} />;
  if (!state) {
    return <Navigate to={`/auth?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  // сервер проверяет права сам; здесь у администратора только кабинет, у остальных только сайт
  if (state.user.isAdmin !== admin) return <Navigate to={state.user.isAdmin ? '/admin' : '/course'} replace />;
  // временный пароль нужно заменить, прежде чем продолжать
  const passwordPage = admin ? '/admin/password' : '/profile';
  if (state.user.mustChangePassword && location.pathname !== passwordPage) return <Navigate to={passwordPage} replace />;
  // конкурсант сначала знакомится с компетенциями и выбирает одну: до этого открыты только они и профиль
  const choosing = !admin && state.user.role === 'competitor' && !state.competency;
  if (choosing && !location.pathname.startsWith('/competencies') && location.pathname !== '/profile') {
    return <Navigate to="/competencies/all" replace />;
  }
  return admin ? <AdminShell /> : <AppShell limited={choosing} />;
}

function Toast({ kind, onDone }: { kind: AchievementKey; onDone: (k: AchievementKey) => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const timer = setTimeout(() => onDone(kind), 6000);
    return () => clearTimeout(timer);
  }, [kind, onDone]);
  return (
    <motion.li layout initial={{ opacity: 0, x: 60, scale: 0.9 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 60 }} className="card flex items-center gap-3 p-3 pr-2 !shadow-lift">
      <motion.div initial={{ rotate: -25, scale: 0.5 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', delay: 0.15 }}>
        <Badge kind={kind} unlocked className="h-14 w-12" />
      </motion.div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold uppercase tracking-wide text-teal-ink">{t('achievements.new')}</p>
        <p className="font-bold">{t(`achievements.${kind}.title`)}</p>
        <p className="text-sm text-muted max-sm:hidden">{t(`achievements.${kind}.text`, { percent: EXCELLENT_PERCENT })}</p>
      </div>
      <button type="button" onClick={() => onDone(kind)} aria-label={t('nav.close')} className="grid size-9 place-items-center self-start rounded-lg hover:bg-[#eef3ff]">
        <X size={16} aria-hidden />
      </button>
    </motion.li>
  );
}

export function Toasts() {
  const { fresh, dismiss } = useStore();
  return (
    <ul aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-40 flex w-[min(92vw,360px)] flex-col gap-3 [&>li]:pointer-events-auto">
      <AnimatePresence>
        {fresh.map((kind) => <Toast key={kind} kind={kind} onDone={dismiss} />)}
      </AnimatePresence>
    </ul>
  );
}
