/** Кто начал, прошёл, сдал или не сдал, получил сертификат. */
import { Award, ChevronRight, Download, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PEOPLE_STATUSES, type PeopleStatus, type Person, type StatsRole } from '../../../shared/stats';
import type { Certificate } from '../../../shared/types';
import { formatDate, useLang } from '../../i18n';
import { download, toCsv, type Row } from '../../lib/report';
import { ErrorState, Loading } from '../ui';
import { CertificateDialog } from './CertificateDialog';
import { usePeople } from './usePeople';

interface Props {
  filter: { from: string; to: string; role: StatsRole };
  status: PeopleStatus;
  /** Без этого обработчика список показывается без переключателя отбора. */
  onStatus?: (status: PeopleStatus) => void;
  onOpen: (userId: string) => void;
  /** Во вкладке «Сертификаты» нажатие на участника сразу показывает его сертификат, а не карточку. */
  openCertificate?: boolean;
}

const matches = (person: Person, status: PeopleStatus) => status === 'all' || person.flags[status];
const tag = 'rounded-full px-3 py-1 text-xs font-bold';

export function People({ filter, status, onStatus, onOpen, openCertificate = false }: Props) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const { people, error, retry } = usePeople(filter);
  const [search, setSearch] = useState('');
  const [certificate, setCertificate] = useState<Certificate | null>(null);

  if (error) return <ErrorState code={error} onRetry={retry} />;
  if (!people) return <Loading />;

  const needle = search.trim().toLocaleLowerCase();
  const shown = people.filter(
    (p) => matches(p, status) && (!needle || p.fullName.toLocaleLowerCase().includes(needle) || p.login.includes(needle)),
  );

  const learning = (p: Person) =>
    p.completedAt ? t('people.done') : p.startedAt ? t('people.inProgress', { done: p.lessonsDone, total: p.lessonsTotal }) : t('people.notStarted');
  const exam = (p: Person) => {
    const text = p.passed ? t('people.examPassed') : p.best !== null ? t('people.examFailed') : t('people.examNone');
    return p.best === null ? text : `${text} · ${p.best}%`;
  };

  function exportList() {
    const rows: Row[] = [
      [t('people.name'), t('people.login'), t('stats.role'), t('people.learning'), t('people.exam'), t('stats.attempts'), t('people.certificate')],
      ...shown.map((p): Row => [p.fullName, p.login, p.role ? t(`roles.${p.role}`) : '', learning(p), exam(p), p.attempts, p.certificates.map((c) => c.number).join(', ')]),
    ];
    download(`skills-academy-people-${status}.csv`, toCsv(rows));
  }

  return (
    <div className="space-y-3">
      {onStatus && (
        <div role="group" aria-label={t('people.filter')} className="flex flex-wrap gap-2">
          {PEOPLE_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              data-status={s}
              aria-pressed={s === status}
              onClick={() => onStatus(s)}
              className={`flex min-h-11 items-center gap-2 rounded-2xl px-4 text-sm font-bold ${s === status ? 'bg-brand-strong text-white shadow-btn' : 'bg-white shadow-card hover:bg-[#eef3ff]'}`}
            >
              {t(`people.statuses.${s}`)}
              <span data-count={s} className={`rounded-full px-2 py-0.5 text-xs ${s === status ? 'bg-white/25' : 'bg-[#e4ecff] text-brand-strong'}`}>
                {people.filter((p) => matches(p, s)).length}
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <label className="relative min-w-56 flex-1">
          <span className="sr-only">{t('people.search')}</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={19} aria-hidden />
          <input className="field !pl-11" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('people.search')} maxLength={100} />
        </label>
        <button type="button" className="btn btn-ghost" disabled={!shown.length} onClick={exportList}>
          <Download size={18} aria-hidden />{t('people.export')}
        </button>
      </div>

      {!shown.length && <p className="card p-6 text-muted">{t('people.empty')}</p>}
      <ul className="space-y-2">
        {shown.map((p) => (
          <li key={`${p.userId}:${p.role}`} data-person={p.login} className="card flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
            <button type="button" data-open onClick={() => (openCertificate && p.certificates[0] ? setCertificate(p.certificates[0]) : onOpen(p.userId))} className="flex min-w-56 flex-1 items-center gap-2 text-left">
              <span className="min-w-0">
                <strong className="block text-lg leading-snug">{p.fullName}</strong>
                <span className="block break-all text-sm text-muted">{p.login}{p.role ? ` · ${t(`roles.${p.role}`)}` : ''}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
            </button>
            <span className="flex flex-wrap items-center gap-2">
              <span className={`${tag} ${p.completedAt ? 'bg-[#dcf7f3] text-teal-ink' : p.startedAt ? 'bg-[#e4ecff] text-brand-strong' : 'bg-[#f1f3f8] text-muted'}`}>
                {t('people.learning')}: {learning(p)}
              </span>
              <span className={`${tag} ${p.passed ? 'bg-[#dcf7f3] text-teal-ink' : p.best !== null ? 'bg-[#ffe9e6] text-[#a3261b]' : 'bg-[#f1f3f8] text-muted'}`}>
                {t('people.exam')}: {exam(p)}
              </span>
              {p.certificates[0] && (
                <button type="button" data-view onClick={() => setCertificate(p.certificates[0]!)} className="flex min-h-10 items-center gap-1.5 rounded-xl bg-[#fff0dc] px-3 text-sm font-bold text-[#8a4b00] hover:bg-[#ffe4bf]">
                  <Award size={17} aria-hidden />{t('people.view')} · {formatDate(p.certificates[0].issuedAt, lang)}
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">{t('people.note')}</p>
      <CertificateDialog certificate={certificate} onClose={() => setCertificate(null)} />
    </div>
  );
}
