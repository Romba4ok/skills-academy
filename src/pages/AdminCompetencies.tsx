/** Кабинет администратора: компетенции, закрепление экспертов, записанные студенты. */
import { ArrowLeft, Eye, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { SECTORS, sectorName } from '../../shared/content/competencies';
import type { AdminCompetency, ApiErrorCode, ExpertCandidate, ExpertPanel, L } from '../../shared/types';
import { PageEditor, StudentsTable } from '../components/competencies/PageEditor';
import { ErrorState, Loading, Modal, Reveal } from '../components/ui';
import { useLang } from '../i18n';
import { api, errorCode } from '../lib/api';
import { pickText } from '../lib/competency';

export default function AdminCompetencies() {
  const { t } = useTranslation();
  const { lang } = useLang();
  const [list, setList] = useState<AdminCompetency[] | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [failed, setFailed] = useState<ApiErrorCode | null>(null);
  const [archive, setArchive] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api.adminCompetencies().then(setList, (e) => setError(errorCode(e)));
  }, []);
  useEffect(load, [load]);

  const replace = (item: AdminCompetency) => setList((l) => l && l.map((c) => (c.id === item.id ? item : c)));

  async function toggle(item: AdminCompetency) {
    setFailed(null);
    try {
      replace(await api.adminUpdateCompetency(item.id, { enrollmentOpen: !item.enrollmentOpen }));
    } catch (e) {
      setFailed(errorCode(e));
    }
  }

  if (error) return <ErrorState code={error} onRetry={load} />;
  if (!list) return <Loading />;

  const shown = list.filter((c) => archive || !c.archived);
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold sm:text-4xl">{t('competencies.admin.title')}</h1>
          <p className="mt-1 max-w-3xl text-muted">{t('competencies.admin.lead')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={archive} onChange={(e) => setArchive(e.target.checked)} />{t('competencies.admin.showArchived')}
          </label>
          <Link to="/admin/competencies/new" className="btn btn-primary">
            <Plus size={18} aria-hidden />{t('competencies.admin.add')}
          </Link>
        </div>
      </header>
      {failed && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${failed}`)}</p>}

      {SECTORS.map((sector) => {
        const items = shown.filter((c) => c.sector === sector.id);
        if (!items.length) return null;
        return (
          <Reveal key={sector.id} className="card p-5">
            <h2 className="mb-3 text-lg font-extrabold">{sector.name[lang]}</h2>
            <ul className="divide-y divide-line">
              {items.map((c) => (
                <li key={c.id} className={`flex flex-wrap items-center gap-x-5 gap-y-2 py-3 ${c.archived ? 'opacity-60' : ''}`}>
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="font-bold">{pickText(c.name, lang)}{c.archived && <span className="ml-2 rounded-full bg-[#eef1f8] px-2 py-0.5 text-xs font-bold text-muted">{t('competencies.admin.archived')}</span>}</p>
                    <p className="text-sm text-muted">
                      {c.experts.length ? c.experts.map((e) => e.fullName).join(', ') : t('competencies.noExperts')}
                    </p>
                  </div>
                  {/* итоги записанных: сколько прошли обучение, сдали экзамен, получили сертификат */}
                  <dl data-progress className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                    {([['students', c.students], ['learned', c.progress.learned], ['passed', c.progress.passed], ['certified', c.progress.certified]] as const).map(([k, n]) => (
                      <div key={k} className="flex gap-1 whitespace-nowrap"><dt>{t(`competencies.admin.stat.${k}`)}:</dt><dd className="font-bold text-ink">{n}</dd></div>
                    ))}
                  </dl>
                  <button type="button" role="switch" aria-checked={c.enrollmentOpen} onClick={() => void toggle(c)} className={`min-h-10 rounded-full px-4 text-sm font-bold ${c.enrollmentOpen ? 'bg-[#d3f3f0] text-teal-ink' : 'bg-[#eef1f8] text-muted'}`}>
                    {t(c.enrollmentOpen ? 'competencies.admin.enrollmentOpen' : 'competencies.admin.enrollmentClosed')}
                  </button>
                  <Link to={`/admin/competencies/${c.id}`} className="btn btn-primary !min-h-10 !py-2">{t('competencies.admin.page')}</Link>
                </li>
              ))}
            </ul>
          </Reveal>
        );
      })}
    </div>
  );
}

/** Страница одной компетенции для администратора: правка страницы и материалов, эксперты, студенты. */
export function AdminCompetencyPage() {
  const { id = '' } = useParams();
  return id === 'new' ? <NewCompetency /> : <CompetencyAdmin id={id} />;
}

/** Новая компетенция: та же страница, что и у готовой, только ещё пустая. «Создать» сохраняет её и открывает настоящую страницу. */
function NewCompetency() {
  const { t } = useTranslation();
  const { lang } = useLang();
  const navigate = useNavigate();
  const [sector, setSector] = useState<string>(SECTORS[0].id);
  const [panel] = useState<ExpertPanel>(() => {
    const empty = { ru: '', kk: '' };
    return {
      competency: { id: '', sector: SECTORS[0].id, name: empty, short: empty, intro: empty, enrollmentOpen: true, archived: false, mine: false, coverId: null, experts: [] },
      files: [],
      links: [],
      events: [],
      students: [],
    };
  });

  async function create({ name, short, intro }: { name: L; short: L; intro: L }) {
    const created = await api.adminCreateCompetency({ sector, name, short });
    if (intro.ru.trim() || intro.kk.trim()) await api.expertSave(created.id, { short, intro });
    navigate(`/admin/competencies/${created.id}`, { replace: true });
  }

  return (
    <div className="space-y-5">
      <Link to="/admin/competencies" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-strong"><ArrowLeft size={16} aria-hidden />{t('competencies.admin.title')}</Link>
      <PageEditor
        panel={{ ...panel, competency: { ...panel.competency, sector } }}
        onChange={() => undefined}
        nameEditable
        onCreate={create}
        controls={(
          <label>
            <span className="sr-only">{t('competencies.admin.sector')}</span>
            <select className="min-h-10 rounded-full bg-white px-4 text-sm font-bold text-ink shadow-card" value={sector} onChange={(e) => setSector(e.target.value)}>
              {SECTORS.map((s) => <option key={s.id} value={s.id}>{s.name[lang]}</option>)}
            </select>
          </label>
        )}
        expertsAction={<p className="rounded-2xl bg-[#eef3ff] p-4 text-sm text-muted">{t('competencies.admin.afterCreate')}</p>}
      />
    </div>
  );
}

function CompetencyAdmin({ id }: { id: string }) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const [item, setItem] = useState<AdminCompetency | null>(null);
  const [panel, setPanel] = useState<ExpertPanel | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [params] = useSearchParams();
  const first = params.get('tab');
  const [tab, setTab] = useState<'page' | 'students'>(first === 'students' ? first : 'page');
  const [picking, setPicking] = useState(false);

  const load = useCallback(() => {
    setError(null);
    setItem(null);
    setPanel(null);
    api.adminCompetencies().then((l) => {
      const found = l.find((c) => c.id === id);
      if (found) setItem(found);
      else setError('not_found');
    }, (e) => setError(errorCode(e)));
    api.expertPanel(id).then(setPanel, (e) => setError(errorCode(e)));
  }, [id]);
  useEffect(load, [load]);

  // что изменилось в карточке, сразу видно и на странице: эксперты, направление, набор, архив
  const sync = (next: AdminCompetency) => {
    setItem(next);
    setPanel((p) => p && { ...p, competency: { ...p.competency, experts: next.experts, sector: next.sector, archived: next.archived, enrollmentOpen: next.enrollmentOpen } });
  };

  if (error) return <ErrorState code={error} onRetry={load}><Link to="/admin/competencies" className="btn btn-ghost">{t('competencies.admin.title')}</Link></ErrorState>;
  if (!item || !panel) return <Loading />;

  const tabs = ['page', 'students'] as const;
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to="/admin/competencies" className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-brand-strong"><ArrowLeft size={16} aria-hidden />{t('competencies.admin.title')}</Link>
          <h1 className="text-3xl font-extrabold sm:text-4xl">{pickText(item.name, lang)}</h1>
        </div>
        <Link to={`/admin/competencies/${item.id}/preview`} className="btn btn-ghost !min-h-10 !py-2"><Eye size={17} aria-hidden />{t('competencies.expert.viewAsStudent')}</Link>
      </header>
      <div role="group" aria-label={t('competencies.admin.title')} className="flex flex-wrap gap-2">
        {tabs.map((k) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`btn !min-h-11 !py-2 ${tab === k ? 'btn-primary' : 'btn-ghost'}`}>
            {t(`competencies.admin.tabs.${k}`)}{k === 'students' ? ` · ${panel.students.length}` : ''}
          </button>
        ))}
      </div>
      {/* вкладки не размонтируются: недописанный текст не пропадает при переключении */}
      <div hidden={tab !== 'page'}>
        <PageEditor
          panel={panel}
          onChange={setPanel}
          nameEditable
          controls={<BannerControls item={item} onChange={sync} />}
          expertsAction={(
            <button type="button" className="btn btn-primary w-full" onClick={() => setPicking(true)}>
              <UserPlus size={18} aria-hidden />{t(item.experts.length ? 'competencies.admin.changeExperts' : 'competencies.admin.pickExpertBtn')}
            </button>
          )}
        />
      </div>
      <div hidden={tab !== 'students'}><StudentsTable panel={panel} /></div>
      <DeleteZone item={item} />
      <Modal open={picking} onClose={() => setPicking(false)} label={t('competencies.admin.expertsTitle')}>
        {picking && (
          <div className="space-y-4 p-1">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-extrabold">{t('competencies.admin.expertsTitle')}</h2>
              <button type="button" onClick={() => setPicking(false)} aria-label={t('nav.close')} className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#eaf0ff]"><X aria-hidden /></button>
            </div>
            <Experts item={item} onChange={sync} />
          </div>
        )}
      </Modal>
    </div>
  );
}

/** Переключатели в баннере страницы: набор, направление, архив. Применяются сразу. */
function BannerControls({ item, onChange }: { item: AdminCompetency; onChange: (c: AdminCompetency) => void }) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const [error, setError] = useState<ApiErrorCode | null>(null);

  async function patch(body: { enrollmentOpen?: boolean; archived?: boolean; sector?: string }) {
    setError(null);
    try {
      onChange(await api.adminUpdateCompetency(item.id, body));
    } catch (e) {
      setError(errorCode(e));
    }
  }

  const pill = 'min-h-10 rounded-full px-4 text-sm font-bold shadow-card transition-colors';
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <button type="button" role="switch" aria-checked={item.enrollmentOpen} onClick={() => void patch({ enrollmentOpen: !item.enrollmentOpen })} className={`${pill} ${item.enrollmentOpen ? 'bg-[#d3f3f0] text-teal-ink' : 'bg-white text-muted'}`}>
        {t(item.enrollmentOpen ? 'competencies.admin.enrollmentOpen' : 'competencies.admin.enrollmentClosed')}
      </button>
      <label>
        <span className="sr-only">{t('competencies.admin.sector')}</span>
        <select className={`${pill} max-w-full bg-white text-ink`} value={item.sector} onChange={(e) => void patch({ sector: e.target.value })}>
          {SECTORS.map((s) => <option key={s.id} value={s.id}>{s.name[lang]}</option>)}
          {!SECTORS.some((s) => s.id === item.sector) && <option value={item.sector}>{sectorName(item.sector)[lang]}</option>}
        </select>
      </label>
      <button type="button" role="switch" aria-checked={item.archived} onClick={() => void patch({ archived: !item.archived })} className={`${pill} ${item.archived ? 'bg-[#ffe9e6] text-[#a3261b]' : 'bg-white text-muted'}`}>
        {t(item.archived ? 'competencies.admin.inArchive' : 'competencies.admin.toArchive')}
      </button>
      {error && <span role="alert" className="rounded-full bg-[#ffe9e6] px-3 py-1.5 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</span>}
    </div>
  );
}

function Experts({ item, onChange }: { item: AdminCompetency; onChange: (c: AdminCompetency) => void }) {
  const { t } = useTranslation();
  const [candidates, setCandidates] = useState<ExpertCandidate[] | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);

  useEffect(() => {
    api.adminExperts().then(setCandidates, (e) => setError(errorCode(e)));
  }, []);

  const free = (candidates ?? []).filter((c) => !item.experts.some((e) => e.id === c.id));

  async function run(action: () => Promise<AdminCompetency>) {
    setError(null);
    try {
      onChange(await action());
    } catch (e) {
      setError(errorCode(e));
    }
  }

  return (
    <section aria-labelledby="experts-title" className="space-y-3">
      <h3 id="experts-title" className="text-lg font-extrabold">{t('competencies.admin.expertsTitle')}</h3>
      {item.experts.length ? (
        <ul className="flex flex-wrap gap-2">
          {item.experts.map((e) => (
            <li key={e.id} className="flex max-w-full items-center gap-1 rounded-3xl bg-[#e6eeff] py-1 pl-4 pr-1 font-semibold">
              <span className="min-w-0 [overflow-wrap:anywhere]">{e.fullName}</span>
              <button type="button" onClick={() => void run(() => api.adminUnassignExpert(item.id, e.id))} aria-label={t('competencies.admin.unassign', { name: e.fullName })} className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-white">
                <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="text-muted">{t('competencies.admin.expertsNone')}</p>}
      {candidates && (free.length ? (
        // список с кнопками вместо выпадающего: длинные имена переносятся и не выходят за окно
        <ul className="max-h-72 space-y-2 overflow-y-auto pr-1" aria-label={t('competencies.admin.pickExpert')}>
          {free.map((c) => (
            <li key={c.id} data-candidate={c.login} className="flex items-center gap-3 rounded-2xl bg-[#f3f6ff] p-3">
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <strong className="block leading-snug">{c.fullName}</strong>
                <span className="block text-sm text-muted">{c.login}</span>
              </span>
              <button type="button" className="btn btn-primary !min-h-10 shrink-0 !py-2" aria-label={`${t('competencies.admin.addExpert')}: ${c.fullName}`} onClick={() => void run(() => api.adminAssignExpert(item.id, c.id))}>
                {t('competencies.admin.addExpert')}
              </button>
            </li>
          ))}
        </ul>
      ) : !item.experts.length && <p className="text-sm text-muted">{t('competencies.admin.noCandidates')}</p>)}
      {error && <p role="alert" className="font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
    </section>
  );
}

/** Удаление навсегда. Студентов сначала переводят в другую компетенцию; название вводится вручную. */
function DeleteZone({ item }: { item: AdminCompetency }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = item.students > 0;

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.adminDeleteCompetency(item.id, typed);
      navigate('/admin/competencies', { replace: true });
    } catch (e) {
      setError(errorCode(e));
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border-[1.5px] border-[#f3c4bd] bg-[#fff8f6] p-6" aria-labelledby="delete-title">
      <h2 id="delete-title" className="text-lg font-extrabold text-[#a3261b]">{t('competencies.admin.delete.title')}</h2>
      <p className="mt-1 max-w-3xl text-sm text-ink/80">{t('competencies.admin.delete.lead')}</p>
      {blocked && <p className="mt-2 text-sm font-semibold text-[#a3261b]">{t('competencies.admin.delete.blocked', { n: item.students })}</p>}
      <button type="button" className="btn mt-3 !bg-[#a3261b] text-white" disabled={blocked} onClick={() => { setOpen(true); setTyped(''); setError(null); }}>
        <Trash2 size={18} aria-hidden />{t('competencies.admin.delete.button')}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} label={t('competencies.admin.delete.title')}>
        {open && (
          <div className="space-y-4 p-1">
            <h2 className="text-2xl font-extrabold">{t('competencies.admin.delete.ask')}</h2>
            <p>{t('competencies.admin.delete.what')}</p>
            <label className="block">
              <span className="mb-1 block font-semibold">{t('competencies.admin.delete.type', { name: item.name.ru })}</span>
              <input className="field" name="confirm" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </label>
            {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
              <button type="button" className="btn !bg-[#a3261b] text-white" disabled={busy || typed.trim() !== item.name.ru} onClick={() => void remove()}>
                {t('competencies.admin.delete.confirm')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
