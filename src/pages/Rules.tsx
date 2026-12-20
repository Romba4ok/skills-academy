import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Download, FileText, GraduationCap, Search } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { RULES_EDITION, RULES_PDF } from '../../shared/config';
import { lessonIdsOf } from '../../shared/content/courses';
import { LESSONS, lessonById } from '../../shared/content/lessons';
import { Highlight, RuleBlock } from '../components/RuleBlock';
import { useLang } from '../i18n';
import { SECTIONS, type Section } from '../lib/material';
import { useStore } from '../lib/store';

/** Названия разделов на казахском — только для навигации, текст остаётся оригинальным. */
const TITLES_KK = [
  'Жалпы ереже', 'Жарыстарды ұйымдастыру', 'Құзыреттіліктер', 'Тіркеу', 'Қолжетімділік және аккредиттеу', 'Рөлдер',
  'Құзыреттілікті басқару', 'Техникалық сипаттамалар', 'Инфрақұрылымдық парақтар', 'Конкурстық тапсырмалар',
  'Бағалау критерийлері', 'Мәселелер мен дауларды шешу', 'Коммуникациялар', 'Денсаулық, қауіпсіздік және қоршаған орта',
];

const sentenceCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
const inside = (ref: string, point: string) => ref === point || ref.startsWith(`${point}.`);

export default function Rules() {
  const { t } = useTranslation();
  const { lang, pick } = useLang();
  const { state } = useStore();
  const [params] = useSearchParams();
  const target = params.get('p') ?? '';
  const [input, setInput] = useState('');
  const query = useDeferredValue(input.trim().toLowerCase());
  const [open, setOpen] = useState<Set<number>>(() => new Set(target ? [Number(target.split('.')[0])] : [1]));

  useEffect(() => {
    if (!target) return;
    setOpen((s) => new Set(s).add(Number(target.split('.')[0])));
    // ждём раскрытия раздела
    const timer = setTimeout(() => document.getElementById(`p-${target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    return () => clearTimeout(timer);
  }, [target]);

  const results = useMemo(() => {
    if (query.length < 2) return SECTIONS;
    return SECTIONS.map((s) => ({
      ...s,
      blocks: s.blocks.filter((b) => `${b.point} ${b.text ?? b.rows?.flat().join(' ') ?? ''}`.toLowerCase().includes(query)),
    })).filter((s) => s.blocks.length || s.title.toLowerCase().includes(query));
  }, [query]);
  const searching = query.length >= 2;
  const found = results.reduce((n, s) => n + s.blocks.length, 0);

  const role = state?.user.role;
  const lessonsFor = (point: string) =>
    (role ? lessonIdsOf(role).map((id) => lessonById(id)!) : LESSONS).filter((l) => l.refs.some((r) => inside(r, point)));

  const title = (s: Section) => (lang === 'kk' ? TITLES_KK[s.num - 1]! : sentenceCase(s.title));
  const toggle = (n: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (!next.delete(n)) next.add(n);
      return next;
    });
  const jump = (n: number) => {
    setOpen((s) => new Set(s).add(n));
    setTimeout(() => document.getElementById(`p-${n}`)?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  return (
    <div className="mx-auto max-w-[1180px] px-0 py-2">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4 px-4 lg:px-0">
        <div className="max-w-2xl">
          <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-[#d8f5f1] px-3 py-1 text-xs font-bold text-teal-ink">
            <FileText size={14} aria-hidden />{t('rules.original')}
          </p>
          <h1 className="text-3xl font-extrabold sm:text-4xl">{t('rules.title')}</h1>
          <p className="mt-2 text-muted">{t('rules.lead', { edition: RULES_EDITION })}</p>
          {lang === 'kk' && <p className="mt-2 rounded-xl bg-[#fff1dd] p-3 text-sm">{t('rules.langNote')}</p>}
        </div>
        <a href={RULES_PDF} download className="btn btn-primary"><Download size={18} aria-hidden />{t('rules.download')}</a>
      </header>

      <div className="grid gap-5 px-4 lg:px-0 xl:grid-cols-[270px_minmax(0,1fr)]">
        <aside className="card h-fit p-4 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto">
          <h2 className="mb-2 font-extrabold">{t('rules.contents')}</h2>
          <ol className="grid gap-0.5 sm:grid-cols-2 xl:grid-cols-1">
            {SECTIONS.map((s) => (
              <li key={s.num}>
                <button type="button" onClick={() => { setInput(''); jump(s.num); }} className="flex w-full gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-[#eef3ff]">
                  <span className="w-5 shrink-0 font-bold text-brand-strong">{s.num}</span>{title(s)}
                </button>
              </li>
            ))}
          </ol>
        </aside>

        <div className="min-w-0 space-y-3">
          <div className="relative">
            <Search size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" className="field !pl-12" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('rules.search')} aria-label={t('rules.search')} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p aria-live="polite" className="text-muted">{searching ? (found || results.length ? t('rules.found', { count: found }) : t('rules.nothing')) : ''}</p>
            <div className="flex gap-4 font-semibold text-brand-strong">
              <button type="button" onClick={() => setOpen(new Set(SECTIONS.map((s) => s.num)))}>{t('rules.expand')}</button>
              <button type="button" onClick={() => setOpen(new Set())}>{t('rules.collapse')}</button>
            </div>
          </div>

          {results.map((s) => {
            const expanded = searching || open.has(s.num);
            return (
              <section key={s.num} id={`p-${s.num}`} className="card scroll-mt-24 overflow-hidden">
                <h2>
                  <button type="button" aria-expanded={expanded} onClick={() => toggle(s.num)} className="flex w-full items-center gap-4 p-4 text-left sm:p-5">
                    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#e4ecff] font-extrabold text-brand-strong">{s.num}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-muted">{t('rules.section', { n: s.num })}</span>
                      <span className="block text-lg font-extrabold leading-snug"><Highlight text={title(s)} query={query} /></span>
                    </span>
                    <ChevronDown className={`shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden />
                  </button>
                </h2>
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                      <div lang="ru" className="space-y-2.5 border-t border-line p-4 leading-relaxed sm:p-6">
                        {s.blocks.map((b, i) => (
                          <RuleBlock key={i} block={b} query={query} target={target} anchor={s.blocks.findIndex((x) => x.point === b.point) === i} />
                        ))}
                        <div className="flex flex-wrap gap-2 pt-2" lang={lang}>
                          {lessonsFor(String(s.num)).map((l) => (
                            <Link key={l.id} to={`/course/lesson/${l.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-[#eef3ff] px-3 py-1.5 text-sm font-semibold text-brand-strong hover:bg-[#dde7ff]">
                              <GraduationCap size={15} aria-hidden />{t('rules.lesson')}: {pick(l.title)}
                            </Link>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
