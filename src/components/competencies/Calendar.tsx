import { CalendarDays, ChevronDown, Clock, Plus, Repeat, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { TIME_ZONE } from '../../../shared/config';
import { TEXT_LIMITS } from '../../../shared/content/competencies';
import type { ApiErrorCode, CompetencyEvent, L } from '../../../shared/types';
import { formatDate, useLang } from '../../i18n';
import { pickText } from '../../lib/competency';

export type NewEvent = { day?: string; weekdays?: number[]; time: { from: string; to: string | null } | null; title: L };

/** Сегодняшняя дата ГГГГ-ММ-ДД в часовом поясе чемпионата. */
export function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Сколько дней от `from` до `day` (обе даты ГГГГ-ММ-ДД). */
export function daysBetween(from: string, day: string): number {
  const utc = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
  return Math.round((utc(day) - utc(from)) / 86_400_000);
}

/** День недели 1 (понедельник) … 7 (воскресенье) для даты ГГГГ-ММ-ДД. */
export function weekdayOf(day: string): number {
  const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))).getUTCDay();
  return d === 0 ? 7 : d;
}

// полдень по UTC попадает в тот же день в любом часовом поясе Казахстана
const asDate = (day: string) => `${day}T12:00:00Z`;
const WEEK = [1, 2, 3, 4, 5, 6, 7];

/** Дата ГГГГ-ММ-ДД, сдвинутая на `n` дней. */
function addDays(day: string, n: number): string {
  const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + n));
  return d.toISOString().slice(0, 10);
}

/**
 * Календарь подготовки. Сверху дни текущей недели (сегодняшний выбран сразу, у дней с занятиями точка);
 * ниже то, что есть в выбранный день: регулярные занятия и разовые события этой даты.
 * Под неделей — ближайшие разовые даты со счётчиком дней, прошедшие свёрнуты.
 * С `manage` — форма добавления и кнопки удаления (эксперт и администратор).
 */
export function CalendarCard({
  events,
  manage,
}: {
  events: CompetencyEvent[];
  manage?: { onAdd: (event: NewEvent) => Promise<ApiErrorCode | null>; onRemove: (id: string) => void };
}) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const now = today();
  const todayWeekday = weekdayOf(now);
  const [picked, setPicked] = useState(todayWeekday);
  const [showPast, setShowPast] = useState(false);
  if (!events.length && !manage) return null;

  const monday = addDays(now, 1 - todayWeekday);
  const week = WEEK.map((d) => ({ weekday: d, day: addDays(monday, d - 1) }));
  const dated = events.filter((e): e is CompetencyEvent & { day: string } => e.day !== null);
  const upcoming = dated.filter((e) => e.day >= now).slice(0, 5);
  const past = dated.filter((e) => e.day < now).reverse();
  const short = t('competencies.calendar.weekShort', { returnObjects: true }) as string[];
  const long = t('competencies.calendar.weekLong', { returnObjects: true }) as string[];

  // что есть в день недели: регулярные занятия этого дня и разовые события на эту дату, по времени
  const onDay = ({ weekday, day }: { weekday: number; day: string }) =>
    events
      .filter((e) => e.weekdays?.includes(weekday) || e.day === day)
      .sort((a, b) => (a.time?.from ?? '99').localeCompare(b.time?.from ?? '99'));
  const selected = week[picked - 1]!;
  const items = onDay(selected);

  const left = (day: string) => {
    const n = daysBetween(now, day);
    if (n === 0) return t('competencies.calendar.today');
    // 1 день, 2–4 дня, 5–20 дней, 21 день…
    const forms = t('competencies.calendar.days', { returnObjects: true }) as string[];
    const tens = n % 100;
    const unit = tens >= 11 && tens <= 14 ? forms[2] : n % 10 === 1 ? forms[0] : n % 10 >= 2 && n % 10 <= 4 ? forms[1] : forms[2];
    return t('competencies.calendar.inDays', { count: n, unit });
  };
  const timeOf = (e: CompetencyEvent) => (e.time ? (e.time.to ? `${e.time.from}–${e.time.to}` : e.time.from) : null);

  const remove = (e: CompetencyEvent) =>
    manage && (
      <button type="button" onClick={() => manage.onRemove(e.id)} aria-label={t('competencies.calendar.remove', { title: pickText(e.title, lang) })} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-white hover:text-[#a3261b]">
        <Trash2 size={17} aria-hidden />
      </button>
    );

  const once = (e: CompetencyEvent & { day: string }, next: boolean, gone = false) => (
    <li key={e.id} data-event className={`flex items-start gap-3 rounded-2xl p-3 ${next ? 'bg-gradient-to-br from-[#eef3ff] to-[#e6faf7] ring-2 ring-brand/25' : 'bg-[#f6f8ff]'} ${gone ? 'opacity-60' : ''}`}>
      <span className={`grid size-12 shrink-0 place-items-center rounded-xl text-center leading-none ${next ? 'bg-brand-strong text-white' : 'bg-white text-ink shadow-card'}`}>
        <span>
          <span className="block text-lg font-extrabold">{Number(e.day.slice(8, 10))}</span>
          <span className="block text-[0.65rem] font-bold uppercase">{new Intl.DateTimeFormat(lang === 'kk' ? 'kk-KZ' : 'ru-RU', { month: 'short', timeZone: 'UTC' }).format(new Date(asDate(e.day))).replace('.', '')}</span>
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold leading-snug [overflow-wrap:anywhere]">{pickText(e.title, lang)}</p>
        <p className="text-sm text-muted">
          {formatDate(asDate(e.day), lang)}
          {timeOf(e) && <> · {timeOf(e)}</>}
          {!gone && <> · <span className={next ? 'font-bold text-teal-ink' : ''}>{left(e.day)}</span></>}
        </p>
      </div>
      {remove(e)}
    </li>
  );

  return (
    <section className="card rounded-3xl p-6" aria-labelledby="calendar-title">
      <h2 id="calendar-title" className="mb-4 flex items-center gap-2 text-2xl font-extrabold">
        <CalendarDays size={24} className="text-brand-strong" aria-hidden />{t('competencies.calendar.title')}
      </h2>
      {manage && <div className="mb-4"><EventForm onAdd={manage.onAdd} /></div>}

      {/* неделя: выбирается день, сегодняшний выбран сразу */}
      <div role="tablist" aria-label={t('competencies.calendar.week')} className="grid grid-cols-7 gap-1">
        {week.map((w) => {
          const active = w.weekday === picked;
          const isToday = w.day === now;
          const busy = onDay(w).length > 0;
          return (
            <button
              key={w.weekday}
              type="button"
              role="tab"
              data-day-tab={w.weekday}
              aria-selected={active}
              aria-label={`${long[w.weekday - 1]}, ${formatDate(asDate(w.day), lang)}${isToday ? `, ${t('competencies.calendar.today')}` : ''}`}
              onClick={() => setPicked(w.weekday)}
              className={`relative flex min-w-0 flex-col items-center rounded-xl py-1.5 leading-tight transition-colors ${active ? 'bg-brand-strong text-white shadow-btn' : isToday ? 'bg-[#e6faf7] text-teal-ink ring-2 ring-teal/40' : 'bg-[#f6f8ff] text-ink hover:bg-[#e4ecff]'}`}
            >
              <span className="text-[0.7rem] font-bold uppercase">{short[w.weekday - 1]}</span>
              <span className="text-base font-extrabold">{Number(w.day.slice(8, 10))}</span>
              <span aria-hidden className={`mt-0.5 size-1.5 rounded-full ${busy ? (active ? 'bg-white' : 'bg-brand') : 'bg-transparent'}`} />
            </button>
          );
        })}
      </div>

      <div role="tabpanel" data-day-panel className="mt-3 rounded-2xl bg-[#f6f8ff] p-3">
        <p className="mb-2 text-sm font-bold text-muted">
          {selected.day === now ? t('competencies.calendar.todayIs', { day: long[picked - 1] }) : `${long[picked - 1]}, ${formatDate(asDate(selected.day), lang)}`}
        </p>
        {items.length ? (
          <ul className="space-y-2">
            {items.map((e) => (
              <li key={e.id} data-event {...(e.weekdays ? { 'data-weekly': '' } : {})} className="flex items-start gap-3 rounded-xl bg-white p-3 shadow-card">
                <span className="w-24 shrink-0 text-sm font-bold text-brand-strong">{timeOf(e) ?? t('competencies.calendar.anyTime')}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-snug [overflow-wrap:anywhere]">{pickText(e.title, lang)}</p>
                  <p className="flex items-center gap-1 text-xs text-muted">
                    {e.weekdays ? <><Repeat size={12} aria-hidden />{t('competencies.calendar.every', { days: e.weekdays.map((d) => short[d - 1]).join(', ') })}</> : <><CalendarDays size={12} aria-hidden />{t('competencies.calendar.onceShort')}</>}
                  </p>
                </div>
                {remove(e)}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">{t('competencies.calendar.dayEmpty')}</p>}
      </div>

      {upcoming.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 flex items-center gap-1.5 text-base font-extrabold"><Clock size={16} aria-hidden />{t('competencies.calendar.dates')}</h3>
          <ul className="space-y-2">{upcoming.map((e, i) => once(e, i === 0))}</ul>
        </div>
      )}
      {past.length > 0 && (
        <div className="mt-3">
          <button type="button" aria-expanded={showPast} onClick={() => setShowPast(!showPast)} className="flex items-center gap-1 text-sm font-semibold text-muted hover:text-ink">
            <ChevronDown size={16} className={`transition-transform ${showPast ? 'rotate-180' : ''}`} aria-hidden />
            {t('competencies.calendar.past', { count: past.length })}
          </button>
          {showPast && <ul className="mt-2 space-y-2">{past.map((e) => once(e, false, true))}</ul>}
        </div>
      )}
    </section>
  );
}

function EventForm({ onAdd }: { onAdd: (event: NewEvent) => Promise<ApiErrorCode | null> }) {
  const { t } = useTranslation();
  const [weekly, setWeekly] = useState(false);
  const [day, setDay] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [title, setTitle] = useState<L>({ ru: '', kk: '' });
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const short = t('competencies.calendar.weekShort', { returnObjects: true }) as string[];
  const long = t('competencies.calendar.weekLong', { returnObjects: true }) as string[];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (weekly && !days.length) return setError('bad_request');
    setBusy(true);
    const time = from ? { from, to: to || null } : null;
    const failed = await onAdd(weekly ? { weekdays: days, time, title } : { day, time, title });
    setError(failed);
    if (!failed) {
      setDay('');
      setDays([]);
      setFrom('');
      setTo('');
      setTitle({ ru: '', kk: '' });
    }
    setBusy(false);
  }

  const toggle = (d: number) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort());

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3 rounded-2xl bg-[#eef3ff] p-4 [&_.field]:w-full [&_.field]:min-w-0">
      <h3 className="text-lg font-extrabold">{t('competencies.calendar.add')}</h3>
      <div role="group" aria-label={t('competencies.calendar.kind')} className="grid grid-cols-2 gap-1 rounded-full bg-white p-1 shadow-card">
        {[false, true].map((w) => (
          <button key={String(w)} type="button" aria-pressed={weekly === w} onClick={() => setWeekly(w)} className={`rounded-full px-3 py-1.5 text-sm font-bold transition-colors ${weekly === w ? 'bg-brand-strong text-white' : 'text-ink hover:bg-[#eef3ff]'}`}>
            {t(w ? 'competencies.calendar.kindWeekly' : 'competencies.calendar.kindOnce')}
          </button>
        ))}
      </div>
      {weekly ? (
        <fieldset>
          <legend className="mb-1 font-semibold">{t('competencies.calendar.whichDays')}</legend>
          <div className="flex flex-wrap gap-1.5">
            {WEEK.map((d) => (
              <button key={d} type="button" data-weekday={d} aria-pressed={days.includes(d)} aria-label={long[d - 1]} onClick={() => toggle(d)} className={`grid h-10 min-w-11 place-items-center rounded-xl px-2 text-sm font-bold transition-colors ${days.includes(d) ? 'bg-brand-strong text-white shadow-btn' : 'bg-white text-ink shadow-card hover:bg-[#e4ecff]'}`}>
                {short[d - 1]}
              </button>
            ))}
          </div>
        </fieldset>
      ) : (
        <label className="block">
          <span className="mb-1 block font-semibold">{t('competencies.calendar.day')}</span>
          <input className="field" name="day" type="date" required value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
      )}
      <fieldset className="min-w-0">
        <legend className="mb-1 font-semibold">{t('competencies.calendar.time')}</legend>
        {/* поля времени узкие: в правой колонке им нужна вся ширина, подписи «с» и «до» стоят слева от них */}
        <div className="grid gap-2">
          <label className="flex min-w-0 items-center gap-2">
            <span className="min-w-7 shrink-0 text-sm text-muted">{t('competencies.calendar.from')}</span>
            <input className="field !min-h-11" name="timeFrom" type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="flex min-w-0 items-center gap-2">
            <span className="min-w-7 shrink-0 text-sm text-muted">{t('competencies.calendar.to')}</span>
            <input className="field !min-h-11" name="timeTo" type="time" disabled={!from} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      </fieldset>
      <label className="block">
        <span className="mb-1 block font-semibold">{t('competencies.calendar.titleRu')}</span>
        <input className="field" name="eventTitle" required minLength={2} maxLength={TEXT_LIMITS.event} placeholder={t(weekly ? 'competencies.calendar.exampleWeekly' : 'competencies.calendar.example')} value={title.ru} onChange={(e) => setTitle({ ...title, ru: e.target.value })} />
      </label>
      <label className="block">
        <span className="mb-1 block font-semibold">{t('competencies.calendar.titleKk')}</span>
        <input className="field" name="eventTitleKk" maxLength={TEXT_LIMITS.event} value={title.kk} onChange={(e) => setTitle({ ...title, kk: e.target.value })} />
      </label>
      {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(weekly && !days.length ? 'competencies.calendar.pickDays' : `errors.${error}`)}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy}><Plus size={18} aria-hidden />{t('competencies.calendar.addButton')}</button>
    </form>
  );
}
