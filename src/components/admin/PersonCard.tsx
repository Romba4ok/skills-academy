/** Карточка участника: уроки, попытки, сертификаты и выдача временного пароля. */
import { ArrowLeft, Award, Copy, KeyRound, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { lessonById } from '../../../shared/content/lessons';
import { ROLES, type AdminCompetency, type AdminUser, type AdminUserDetail, type ApiErrorCode, type Certificate, type Role } from '../../../shared/types';
import { formatPhone, pickText } from '../../lib/competency';
import { formatDate, useLang } from '../../i18n';
import { api, errorCode } from '../../lib/api';
import { ErrorState, Loading, Modal, Reveal } from '../ui';
import { CertificateDialog } from './CertificateDialog';

function Tags({ user }: { user: AdminUser }) {
  const { t } = useTranslation();
  const tag = 'rounded-full px-2.5 py-0.5 text-xs font-bold';
  return (
    <>
      {user.role && <span className={`${tag} bg-[#e4ecff] text-brand-strong`}>{t(`roles.${user.role}`)}</span>}
      {user.isAdmin && <span className={`${tag} bg-[#eeebff] text-[#4b3bbd]`}>{t('admin.admin')}</span>}
      {user.mustChangePassword && <span className={`${tag} bg-[#fff0dc]`}>{t('admin.temporary')}</span>}
    </>
  );
}

export function PersonCard({ id, onBack }: { id: string; onBack: () => void }) {
  const { t } = useTranslation();
  const { lang, pick } = useLang();
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Certificate | null>(null);

  useEffect(() => {
    let stale = false;
    api.adminUser(id).then(
      (value) => !stale && setUser(value),
      (e) => !stale && setError(errorCode(e)),
    );
    return () => {
      stale = true;
    };
  }, [id]);

  async function reset() {
    setBusy(true);
    setError(null);
    try {
      setPassword((await api.adminResetPassword(id)).password);
      setCopied(false);
      setConfirm(false);
      setUser((u) => u && { ...u, mustChangePassword: true });
    } catch (e) {
      setError(errorCode(e));
    }
    setBusy(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(password!);
      setCopied(true);
    } catch {
      // буфер обмена недоступен (не HTTPS) — пароль виден и его можно выделить
    }
  }

  const back = (
    <button type="button" className="btn btn-ghost" onClick={onBack}>
      <ArrowLeft size={18} aria-hidden />{t('common.back')}
    </button>
  );
  if (!user) return <div className="mx-auto max-w-3xl space-y-4">{back}{error ? <ErrorState code={error} onRetry={onBack} /> : <Loading />}</div>;

  const empty = <p className="text-muted">{t('admin.nothing')}</p>;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {back}
      <Reveal className="card space-y-3 p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-extrabold">{user.fullName}</h1>
          <Tags user={user} />
        </div>
        <p className="break-all text-muted">{user.login} · {t('admin.registered', { date: formatDate(user.createdAt, lang) })}</p>
        {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
        {password ? (
          <div role="status" className="rounded-2xl bg-[#dcf7f3] p-4">
            <p className="font-semibold">{t('admin.issued')}</p>
            <p className="mt-2 flex flex-wrap items-center gap-3">
              <code data-temporary className="select-all break-all rounded-xl bg-white px-4 py-2 text-2xl font-bold">{password}</code>
              <button type="button" className="btn btn-ghost" onClick={() => void copy()}>
                <Copy size={17} aria-hidden />{t(copied ? 'admin.copied' : 'admin.copy')}
              </button>
            </p>
          </div>
        ) : user.isAdmin ? (
          <p className="text-sm text-muted">{t('admin.adminReset')}</p>
        ) : confirm ? (
          <div className="rounded-2xl bg-[#fff0dc] p-4">
            <p className="font-semibold">{t('admin.resetAsk', { name: user.fullName })}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void reset()}>{t('admin.resetYes')}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>{t('common.cancel')}</button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setConfirm(true)}>
            <KeyRound size={18} aria-hidden />{t('admin.reset')}
          </button>
        )}
      </Reveal>

      {!user.isAdmin && <ProgramCard user={user} onChange={setUser} />}

      <Reveal className="card p-6">
        <h2 className="mb-3 text-xl font-extrabold">{t('admin.progress')}</h2>
        {user.progress.length ? (
          <ul className="space-y-2">
            {user.progress.map((p) => {
              const lesson = lessonById(p.lessonId);
              return (
                <li key={`${p.role}:${p.lessonId}`} className="flex flex-wrap justify-between gap-x-3 rounded-xl bg-[#eef3ff] px-4 py-2">
                  <span className="font-semibold">{p.completed ? '✓ ' : ''}{lesson ? pick(lesson.title) : p.lessonId} <span className="font-normal text-muted">({t(`roles.${p.role}`)})</span></span>
                  <span className="text-sm">{p.bestCorrect}/{p.total} · {t('admin.tries', { n: p.tries })}</span>
                </li>
              );
            })}
          </ul>
        ) : empty}
      </Reveal>

      <Reveal className="card p-6">
        <h2 className="mb-3 text-xl font-extrabold">{t('admin.attempts')}</h2>
        {user.attempts.length ? (
          <ul className="space-y-2">
            {user.attempts.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-x-3 rounded-xl bg-[#eef3ff] px-4 py-2">
                <span>{formatDate(a.startedAt, lang)} · {t(`roles.${a.role}`)}</span>
                <span className="font-semibold">{a.percent === null ? t('admin.unfinished') : `${a.percent}% — ${t(a.passed ? 'admin.passed' : 'admin.failed')}`}</span>
              </li>
            ))}
          </ul>
        ) : empty}
      </Reveal>

      <Reveal className="card p-6">
        <h2 className="mb-3 text-xl font-extrabold">{t('admin.certificates')}</h2>
        {user.certificates.length ? (
          <ul className="space-y-2">
            {user.certificates.map((c) => (
              <li key={c.number} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#eef3ff] px-4 py-2">
                <span><strong>{c.number}</strong> · {t(`roles.${c.role}`)} · {formatDate(c.issuedAt, lang)}</span>
                <button type="button" data-view className="btn btn-ghost !min-h-10 !py-2" onClick={() => setShown(c)}>
                  <Award size={17} aria-hidden />{t('people.view')}
                </button>
              </li>
            ))}
          </ul>
        ) : empty}
      </Reveal>
      <CertificateDialog certificate={shown} onClose={() => setShown(null)} />
      {!user.isAdmin && <DeleteUser user={user} onDeleted={onBack} />}
    </div>
  );
}

/** Программа и компетенция участника: менять их может только администратор. */
function ProgramCard({ user, onChange }: { user: AdminUserDetail; onChange: (u: AdminUserDetail) => void }) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const [asked, setAsked] = useState<Role | null>(null);
  const [list, setList] = useState<AdminCompetency[] | null>(null);
  const [pick, setPick] = useState(user.competency?.id ?? '');
  const [phone, setPhone] = useState(user.competency ? formatPhone(user.competency.phone) : '');
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const competitor = user.role === 'competitor';

  useEffect(() => {
    if (competitor) api.adminCompetencies().then((l) => setList(l.filter((c) => !c.archived)), (e) => setError(errorCode(e)));
  }, [competitor]);

  async function run(action: () => Promise<AdminUserDetail>) {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const next = await action();
      onChange(next);
      setPick(next.competency?.id ?? '');
      setPhone(next.competency ? formatPhone(next.competency.phone) : '');
      setSaved(true);
    } catch (e) {
      setError(errorCode(e));
    }
    setBusy(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(() => api.adminSetCompetency(user.id, pick, phone));
  }

  return (
    <Reveal className="card space-y-5 p-6" data-program>
      <h2 className="text-xl font-extrabold">{t('admin.programTitle')}</h2>

      <fieldset>
        <legend className="mb-2 font-semibold">{t('admin.program')}</legend>
        <div className="flex flex-wrap gap-3">
          {ROLES.map((r) => (
            <button key={r} type="button" aria-pressed={user.role === r} disabled={busy} onClick={() => user.role !== r && setAsked(r)} className={`btn ${user.role === r ? 'btn-primary' : 'btn-ghost'}`}>
              {t(`roles.${r}`)}
            </button>
          ))}
        </div>
        {asked ? (
          <div className="mt-3 rounded-2xl bg-[#fff0dc] p-4">
            <p className="font-semibold">{t('admin.roleAsk', { name: user.fullName, role: t(`roles.${asked}`) })}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => { const r = asked; setAsked(null); void run(() => api.adminChangeRole(user.id, r)); }}>{t('admin.roleYes')}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setAsked(null)}>{t('common.cancel')}</button>
            </div>
          </div>
        ) : <p className="mt-2 text-sm text-muted">{t('admin.roleHint')}</p>}
      </fieldset>

      {competitor ? (
        <form onSubmit={submit} className="space-y-3">
          <p className="font-semibold">{t('admin.competency')}</p>
          {user.competency ? (
            <p>
              <Link to={`/admin/competencies/${user.competency.id}`} className="font-bold text-brand-strong">{pickText(user.competency.name, lang)}</Link>
              <span className="text-muted"> · {formatPhone(user.competency.phone)}</span>
            </p>
          ) : <p className="text-muted">{t('admin.noCompetency')}</p>}
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
            <label className="min-w-0">
              <span className="sr-only">{t('admin.pickCompetency')}</span>
              <select className="field" name="competency" required value={pick} onChange={(e) => { setPick(e.target.value); setSaved(false); }}>
                <option value="">{t('admin.pickCompetency')}</option>
                {(list ?? []).map((c) => <option key={c.id} value={c.id}>{pickText(c.name, lang)}</option>)}
              </select>
            </label>
            <label className="min-w-0">
              <span className="sr-only">{t('admin.phone')}</span>
              <input className="field" name="phone" type="tel" inputMode="tel" maxLength={24} placeholder="+7 701 123 45 67" value={phone} onChange={(e) => { setPhone(e.target.value); setSaved(false); }} />
            </label>
          </div>
          <p className="text-sm text-muted">{t('admin.competencyHint')}</p>
          <button type="submit" className="btn btn-primary" disabled={busy || !pick}>{t('admin.setCompetency')}</button>
        </form>
      ) : user.role === 'expert' ? (
        <div className="space-y-2">
          <p className="font-semibold">{t('admin.expertOf')}</p>
          {user.expertOf.length ? (
            <ul className="flex flex-wrap gap-2">
              {user.expertOf.map((c) => (
                <li key={c.id}><Link to={`/admin/competencies/${c.id}`} className="inline-block rounded-full bg-[#e6eeff] px-4 py-1.5 font-semibold text-brand-strong">{pickText(c.name, lang)}</Link></li>
              ))}
            </ul>
          ) : <p className="text-muted">{t('admin.expertOfNone')}</p>}
        </div>
      ) : null}

      {saved && <p role="status" className="font-bold text-teal-ink">✓ {t('admin.changed')}</p>}
      {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
    </Reveal>
  );
}

/** Удаление аккаунта навсегда: подтверждается вводом логина. */
function DeleteUser({ user, onDeleted }: { user: AdminUserDetail; onDeleted: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.adminDeleteUser(user.id, typed);
      onDeleted();
    } catch (e) {
      setError(errorCode(e));
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border-[1.5px] border-[#f3c4bd] bg-[#fff8f6] p-6" aria-labelledby="delete-user-title">
      <h2 id="delete-user-title" className="text-lg font-extrabold text-[#a3261b]">{t('admin.deleteUser.title')}</h2>
      <p className="mt-1 text-sm text-ink/80">{t('admin.deleteUser.lead')}</p>
      <button type="button" className="btn mt-3 !bg-[#a3261b] text-white" onClick={() => { setOpen(true); setTyped(''); setError(null); }}>
        <Trash2 size={18} aria-hidden />{t('admin.deleteUser.button')}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} label={t('admin.deleteUser.title')}>
        {open && (
          <div className="space-y-4 p-1">
            <h2 className="text-2xl font-extrabold">{t('admin.deleteUser.ask', { name: user.fullName })}</h2>
            <p>{t('admin.deleteUser.what')}</p>
            {user.certificateCount > 0 && <p className="rounded-xl bg-[#fff0dc] p-3 font-semibold">{t('admin.deleteUser.certificates', { n: user.certificateCount })}</p>}
            <label className="block">
              <span className="mb-1 block font-semibold">{t('admin.deleteUser.type', { login: user.login })}</span>
              <input className="field" name="confirmLogin" autoComplete="off" autoCapitalize="none" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
            </label>
            {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
              <button type="button" className="btn !bg-[#a3261b] text-white" disabled={busy || typed.trim().toLowerCase() !== user.login} onClick={() => void remove()}>
                {t('admin.deleteUser.confirm')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
