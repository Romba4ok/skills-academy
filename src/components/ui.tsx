import { motion } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, LoaderCircle } from 'lucide-react';
import { seasonYear } from '../../shared/config';
import type { ApiErrorCode, Lang } from '../../shared/types';
import { setLang, useLang } from '../i18n';
import { LogoMark } from './art';

export function Brand({ stacked = false, to = '/' }: { stacked?: boolean; to?: string }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className={`flex items-center gap-3 rounded-xl ${stacked ? 'flex-col gap-1 text-center' : ''}`}>
      <LogoMark className={stacked ? 'h-16 w-24' : 'h-10 w-14 shrink-0'} />
      <span className="leading-tight">
        <span className={`block font-extrabold tracking-tight ${stacked ? 'text-2xl' : 'text-lg'}`}>Skills Academy</span>
        <span className="block text-xs font-medium text-muted">{t('brandSub', { year: seasonYear() })}</span>
      </span>
    </Link>
  );
}

export function LangSwitch() {
  const { t } = useTranslation();
  const { lang } = useLang();
  const options: [Lang, string][] = [['ru', 'RU'], ['kk', 'KZ']];
  return (
    <div role="group" aria-label={t('nav.language')} className="flex shrink-0 rounded-full bg-white p-1 shadow-card">
      {options.map(([code, label]) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          className={`min-h-9 min-w-11 rounded-full px-3 text-sm font-bold transition-colors ${
            lang === code ? 'bg-brand-strong text-white' : 'text-muted hover:text-ink'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-[#dfe6f8]">
      <motion.div
        className="h-full rounded-full bg-gradient-to-r from-brand-strong to-brand"
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      />
    </div>
  );
}

export function Ring({ value, size = 160, children }: { value: number; size?: number; children?: ReactNode }) {
  const r = 52;
  const length = 2 * Math.PI * r;
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#dfe6f8" strokeWidth="11" />
        <motion.circle
          cx="60" cy="60" r={r} fill="none" stroke="#356cff" strokeWidth="11" strokeLinecap="round"
          strokeDasharray={length}
          initial={{ strokeDashoffset: length }}
          animate={{ strokeDashoffset: length * (1 - value / 100), opacity: value ? 1 : 0 }}
          transition={{ duration: 1, ease: 'easeOut' }}
        />
      </svg>
      <div className="text-center">{children}</div>
    </div>
  );
}

export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay, ease: 'easeOut' }}>
      {children}
    </motion.div>
  );
}

export function Loading() {
  const { t } = useTranslation();
  return (
    <div role="status" className="grid min-h-60 place-items-center text-muted">
      <div className="flex items-center gap-3">
        <LoaderCircle className="animate-spin text-brand" aria-hidden />
        {t('common.loading')}
      </div>
    </div>
  );
}

export function ErrorState({ code, onRetry, children }: { code: ApiErrorCode; onRetry?: () => void; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="card mx-auto my-8 flex max-w-lg flex-col items-center gap-4 p-8 text-center">
      <AlertTriangle size={34} className="text-[#b86a00]" aria-hidden />
      <p className="font-medium">{t(`errors.${code}`)}</p>
      {onRetry && (
        <button type="button" className="btn btn-primary" onClick={onRetry}>{t('common.retry')}</button>
      )}
      {children}
    </div>
  );
}

export function Modal({ open, onClose, label, children, wide = false }: { open: boolean; onClose: () => void; label: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose} className={`m-auto rounded-3xl bg-white p-0 text-ink shadow-lift ${wide ? 'w-[min(94vw,820px)]' : 'w-[min(92vw,460px)]'}`}>
      {open && <div className={wide ? 'p-4 sm:p-6' : 'p-7'}>{children}</div>}
    </dialog>
  );
}

export function RefChip({ point }: { point: string }) {
  const { t } = useTranslation();
  return (
    <Link
      to={`/rules?p=${point}`}
      onClick={(event) => {
        // в уроке этот пункт уже есть ниже — прокручиваем к нему, не уходя в справочник
        // урок (LessonFlow) отменяет событие, если пункт есть в его материале
        if (!window.dispatchEvent(new CustomEvent('sa:point', { detail: point, cancelable: true }))) event.preventDefault();
      }}
      className="inline-block whitespace-nowrap rounded-full bg-[#ece9ff] px-2.5 py-0.5 text-xs font-bold text-[#4b3bbd] hover:bg-[#ded9ff]">
      {t('common.point', { point })}
    </Link>
  );
}

/** Текст с пометками вида «[6.1.2]» — пометки становятся ссылками на пункты правил. */
export function RichPoint({ text }: { text: string }) {
  const refs = [...text.matchAll(/\[([\d.]+)\]/g)].map((m) => m[1] as string);
  const clean = text.replace(/\s*\[[\d.]+\]/g, '');
  return (
    <>
      {clean}{' '}
      {refs.map((r) => (
        <span key={r} className="mr-1">
          <RefChip point={r} />
        </span>
      ))}
    </>
  );
}
