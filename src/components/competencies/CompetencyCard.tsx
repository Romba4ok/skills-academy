import { motion, useReducedMotion } from 'motion/react';
import { CircleCheck, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Competency } from '../../../shared/types';
import { useLang } from '../../i18n';
import { photoUrl } from '../../lib/api';
import { pickText } from '../../lib/competency';
import { CompetencyIcon } from './CompetencyIcon';

function ExpertLine({ item }: { item: Competency }) {
  const { t } = useTranslation();
  const names = item.experts.map((e) => e.fullName).join(', ');
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted" title={names || undefined}>
      <UserRound size={15} className="shrink-0" aria-hidden />
      <span className="truncate">
        {names ? <><span className="sr-only">{t('competencies.experts')}: </span>{names}</> : t('competencies.noExperts')}
      </span>
    </p>
  );
}

/**
 * Карточка компетенции для каталога: одна на все компетенции, данные берутся из базы.
 * Картинка: фото компетенции, если эксперт его прикрепил, иначе значок категории, иначе общая иллюстрация.
 */
export function CompetencyCard({
  item,
  index,
  canChoose,
  switching,
  hideExperts = false,
  onChoose,
}: {
  item: Competency;
  index: number;
  /** Выбирать компетенцию может конкурсант. */
  canChoose: boolean;
  /** У студента уже есть компетенция: кнопка называется «Перейти сюда». */
  switching: boolean;
  /** Гость: экспертов не показываем, они видны после входа. */
  hideExperts?: boolean;
  onChoose: (c: Competency) => void;
}) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const reduced = useReducedMotion();
  return (
    <motion.li
      layout={!reduced}
      initial={reduced ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? undefined : { opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.3, delay: reduced ? 0 : Math.min(index, 11) * 0.04, ease: 'easeOut' }}
      whileHover={reduced ? undefined : { y: -4 }}
      className={`flex flex-col gap-4 rounded-3xl bg-white p-4 shadow-card transition-shadow duration-300 hover:shadow-lift ${
        item.mine ? 'ring-2 ring-brand-strong shadow-[0_0_0_5px_rgba(53,108,255,0.10),0_14px_30px_rgba(53,108,255,0.16)]' : 'ring-1 ring-transparent'
      }`}
    >
      <div className="flex items-center gap-4">
        <CompetencyIcon
          category={item.sector}
          imageUrl={item.coverId ? photoUrl(item.id, item.coverId) : null}
          className="size-[88px] shrink-0"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <h3 className="text-[1.05rem] font-extrabold leading-snug">{pickText(item.name, lang)}</h3>
          {!hideExperts && <ExpertLine item={item} />}
          {item.mine && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#d9f5ec] px-2.5 py-0.5 text-xs font-extrabold text-[#0b7a5b]">
              <CircleCheck size={13} aria-hidden />{t('competencies.mineBadge')}
            </span>
          )}
          {!item.mine && !item.enrollmentOpen && (
            <span className="inline-block rounded-full bg-[#eef1f8] px-2.5 py-0.5 text-xs font-bold text-muted">{t('competencies.closed')}</span>
          )}
        </div>
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        <Link to={`/competencies/${item.id}`} className="btn btn-ghost !min-h-10 !py-2">{t('competencies.details')}</Link>
        {canChoose && !item.mine && item.enrollmentOpen && (
          <button type="button" className="btn btn-primary !min-h-10 !py-2" onClick={() => onChoose(item)}>
            {t(switching ? 'competencies.switchTo' : 'competencies.choose')}
          </button>
        )}
        {item.mine && (
          <span className="inline-flex min-h-10 items-center gap-1.5 px-2 font-bold text-[#0b7a5b]">
            <CircleCheck size={18} aria-hidden />{t('competencies.selected')}
          </span>
        )}
      </div>
    </motion.li>
  );
}
