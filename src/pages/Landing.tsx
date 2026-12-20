import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, Award, ClipboardList, GraduationCap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { RULES_EDITION, seasonYear } from '../../shared/config';
import { RoleCards } from '../components/RoleCards';
import { Reveal } from '../components/ui';
import { useStore } from '../lib/store';

const PATH = [
  { key: 'pathLearn', icon: GraduationCap, tint: 'bg-[#c4efec] text-teal-ink' },
  { key: 'pathExam', icon: ClipboardList, tint: 'bg-[#e2dcff] text-[#4b3bbd]' },
  { key: 'pathCert', icon: Award, tint: 'bg-[#ffe4c4] text-[#9a5300]' },
] as const;

export default function Landing() {
  const { t } = useTranslation();
  const { state } = useStore();
  // роль уже выбрана — предлагать её заново не нужно (сменить можно в профиле)
  const chosen = Boolean(state?.user.role);
  const reduced = useReducedMotion();
  const { scrollY } = useScroll();
  const shift = useTransform(scrollY, [0, 500], [0, reduced ? 0 : 36]);

  return (
    <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
      <section className="relative mt-4 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#eef2ff] via-[#dceaff] to-[#cfe3ff] shadow-card lg:min-h-[480px]">
        <motion.div style={{ y: shift }} className="relative lg:absolute lg:inset-y-0 lg:right-0 lg:w-[66%]">
          <img
            src="/img/hero.webp"
            alt={t('landing.heroAlt')}
            width={987}
            height={438}
            fetchPriority="high"
            className="h-56 w-full object-cover object-[45%_top] sm:h-80 lg:h-[calc(100%+4px)] lg:[mask-image:linear-gradient(to_right,transparent,black_20%)]"
          />
        </motion.div>
        <div className="relative flex flex-col items-start gap-5 p-6 sm:p-10 lg:w-[48%] lg:py-20">
          <Reveal>
            <h1 className="text-[2.6rem] font-extrabold leading-[1.02] sm:text-6xl">
              {t('landing.title1')} <span className="block text-brand-strong">{t('landing.title2')}</span>
            </h1>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="max-w-md text-lg text-ink/85">{t('landing.lead', { year: seasonYear() })}</p>
          </Reveal>
          <Reveal delay={0.2}>
            <Link to="/course" className="btn btn-primary !px-7 text-lg">
              {t(chosen ? 'landing.resume' : 'nav.start')}
              <ArrowRight aria-hidden />
            </Link>
          </Reveal>
        </div>
      </section>

      {!chosen && (
        <Reveal delay={0.25} className="mt-10">
          <h2 className="mb-5 text-3xl font-extrabold sm:text-4xl">{t('landing.choose')}</h2>
          <RoleCards />
        </Reveal>
      )}

      <Reveal delay={0.35}>
        <ol className="mt-6 flex flex-col items-start gap-4 rounded-3xl bg-[#e6eeff] p-5 sm:flex-row sm:items-center sm:justify-around">
          {PATH.map(({ key, icon: Icon, tint }, i) => (
            <li key={key} className="flex items-center gap-4">
              <span className={`grid size-14 place-items-center rounded-2xl ${tint}`}><Icon aria-hidden /></span>
              <span className="text-lg font-extrabold">{t(`landing.${key}`)}</span>
              {i < PATH.length - 1 && <ArrowRight aria-hidden className="ml-4 hidden text-muted md:block" />}
            </li>
          ))}
        </ol>
        <p className="mt-4 text-center text-sm text-muted">{t('landing.edition', { edition: RULES_EDITION })}</p>
      </Reveal>
    </div>
  );
}
