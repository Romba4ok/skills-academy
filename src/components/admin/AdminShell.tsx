/** Отдельная оболочка кабинета администратора по макету. */
import { motion } from 'motion/react';
import { ChartColumnBig, GraduationCap, KeyRound, LogOut, Shapes, UsersRound } from 'lucide-react';
import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useLocation } from 'react-router';
import { api } from '../../lib/api';
import { Brand, LangSwitch, Loading } from '../ui';

const SECTIONS = [
  { to: '/admin', key: 'overview', icon: ChartColumnBig },
  { to: '/admin/learning', key: 'learning', icon: GraduationCap },
  { to: '/admin/people', key: 'people', icon: UsersRound },
  { to: '/admin/competencies', key: 'competencies', icon: Shapes },
] as const;

/** Обучение, экзамены и сертификаты — один пункт меню, внутри него вкладки (как у участников). */
const LEARNING = [
  { to: '/admin/learning', key: 'learning' },
  { to: '/admin/exams', key: 'exams' },
  { to: '/admin/certificates', key: 'certificates' },
] as const;
const inLearning = (pathname: string) => LEARNING.some((l) => l.to === pathname);

export function AdminShell() {
  const { t } = useTranslation();
  const location = useLocation();
  const { pathname } = location;
  // открытая карточка участника и отбор списка в другой раздел не переносятся
  const params = new URLSearchParams(location.search);
  params.delete('person');
  params.delete('status');
  const search = params.size ? `?${params}` : '';
  const [failed, setFailed] = useState(false);

  async function logout() {
    try {
      await api.logout();
      window.location.assign('/');
    } catch {
      setFailed(true);
    }
  }

  const links = (
    <>
      {SECTIONS.map(({ to, key, icon: Icon }) => (
        <li key={key}>
          {/* фильтры из адреса переносятся между разделами */}
          <NavLink
            to={{ pathname: to, search }}
            end
            className={({ isActive }) =>
              `flex min-h-10 items-center gap-3 whitespace-nowrap rounded-2xl px-3 font-semibold transition-colors lg:min-h-12 lg:px-4 ${isActive || (key === 'learning' && inLearning(pathname)) ? 'bg-[#dfe9ff] text-brand-strong' : 'text-ink hover:bg-[#eef3ff]'}`
            }
          >
            <Icon size={21} className="shrink-0 max-lg:hidden" aria-hidden />
            {t(`stats.nav.${key}`)}
          </NavLink>
        </li>
      ))}
    </>
  );
  const exits = (
    <>
      <NavLink to="/admin/password" className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-2xl px-4 font-semibold ${isActive ? 'bg-[#dfe9ff] text-brand-strong' : 'hover:bg-[#eef3ff]'}`}>
        <KeyRound size={20} aria-hidden />{t('stats.nav.password')}
      </NavLink>
      <button type="button" onClick={() => void logout()} className="flex min-h-11 items-center gap-3 rounded-2xl px-4 font-semibold hover:bg-[#eef3ff]">
        <LogOut size={20} aria-hidden />{t('stats.nav.logout')}
      </button>
    </>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#eef4ff] via-bg to-[#f1f0ff] lg:pl-64">
      <aside className="fixed inset-y-2 left-2 z-20 hidden w-60 flex-col overflow-y-auto rounded-3xl bg-white/95 p-3 shadow-card lg:flex">
        <div className="pb-5 pt-3"><Brand stacked /></div>
        <nav aria-label={t('stats.nav.label')}><ul className="space-y-1.5">{links}</ul></nav>
        <div className="mt-auto grid gap-1 border-t border-line pt-3">{exits}</div>
      </aside>

      <header className="border-b border-line bg-white/90 px-4 py-2.5 lg:hidden">
        <div className="flex items-center justify-between gap-2"><Brand /><LangSwitch /></div>
        <nav aria-label={t('stats.nav.label')}><ul className="mt-2 flex flex-wrap gap-1 text-sm">{links}</ul></nav>
        <div className="flex flex-wrap gap-1 text-sm">{exits}</div>
      </header>

      <div className="mx-auto max-w-[1280px] px-4 pb-16 pt-4 sm:px-6">
        <div className="mb-3 hidden justify-end lg:flex"><LangSwitch /></div>
        {failed && <p role="alert" className="mb-3 font-semibold text-[#a3261b]">{t('errors.network')}</p>}
        <main id="main">
          {inLearning(pathname) && (
            <nav aria-label={t('stats.nav.learningTabs')} className="mb-4 flex flex-wrap gap-2">
              {LEARNING.map(({ to, key }) => (
                <NavLink key={key} to={{ pathname: to, search }} end className={({ isActive }) => `btn !min-h-11 !py-2 ${isActive ? 'btn-primary' : 'btn-ghost'}`}>
                  {t(`stats.nav.${key}`)}
                </NavLink>
              ))}
            </nav>
          )}
          <motion.div key={pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
            <Suspense fallback={<Loading />}><Outlet /></Suspense>
          </motion.div>
        </main>
      </div>
    </div>
  );
}
