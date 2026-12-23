import { ArrowRight, LogOut, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { PasswordForm } from '../components/PasswordForm';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { EXCELLENT_PERCENT, percentOf } from '../../shared/config';
import { ACHIEVEMENTS, ROLES, type ApiErrorCode } from '../../shared/types';
import { Badge } from '../components/art';
import { LangSwitch, Modal, Reveal } from '../components/ui';
import { formatDate, useLang } from '../i18n';
import { formatPhone, pickText } from '../lib/competency';
import { api, errorCode, type State } from '../lib/api';
import { useStore } from '../lib/store';

export default function Profile() {
  const { t } = useTranslation();
  const { lang } = useLang();
  const { state, apply } = useStore();
  const { user, attempts, progress } = state!;
  const [name, setName] = useState(user.fullName);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);

  async function run(action: () => Promise<State>) {
    setError(null);
    setSaved(false);
    try {
      apply(await action());
      return true;
    } catch (e) {
      setError(errorCode(e));
      return false;
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => api.updateMe({ fullName: name }))) setSaved(true);
  }

  async function logout() {
    try {
      await api.logout();
      // полная перезагрузка: чистое состояние и главная, а не форма входа
      window.location.assign('/');
    } catch (e) {
      setError(errorCode(e));
    }
  }

  const finished = attempts.filter((a) => a.finishedAt);
  const lessons = ROLES.reduce((n, r) => n + Object.values(progress[r]).filter((l) => l.completedAt).length, 0);
  const best = finished.length ? Math.max(...finished.map((a) => percentOf(a.correct ?? 0, a.total))) : null;
  const stats = [
    { label: t('profile.lessons'), value: lessons },
    { label: t('profile.attempts'), value: finished.length },
    { label: t('profile.best'), value: best === null ? '—' : `${best}%` },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-3xl font-extrabold">{t('profile.title')}</h1>
      {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}

      {user.mustChangePassword && (
        <p role="alert" className="rounded-2xl bg-[#fff0dc] p-4 font-semibold">{t('profile.mustChange')}</p>
      )}
      {user.mustChangePassword && <PasswordForm key="password" />}

      <Reveal className="card space-y-5 p-6">
        <form onSubmit={(e) => void submit(e)} className="flex flex-wrap items-end gap-3">
          <label className="min-w-60 flex-1">
            <span className="mb-1 block font-semibold">{t('profile.fullName')}</span>
            <input className="field" value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} required minLength={2} maxLength={100} autoComplete="name" />
          </label>
          <button type="submit" className="btn btn-primary" disabled={name.trim() === user.fullName}>{t('common.save')}</button>
          {saved && <span role="status" className="pb-3 font-bold text-teal-ink">✓ {t('common.saved')}</span>}
        </form>
        <p><span className="font-semibold">{t('profile.login')}:</span> {user.login}</p>
        {user.role && <PhoneForm expert={user.role === 'expert'} />}
        {/* программа выбирается один раз, при регистрации, и в профиле не меняется */}
        {user.role && <p><span className="font-semibold">{t('profile.program')}:</span> {t(`roles.${user.role}`)}</p>}
        <div className="flex items-center gap-3"><span className="font-semibold">{t('nav.language')}</span><LangSwitch /></div>
      </Reveal>

      {user.role === 'competitor' && state!.competency && <CompetencyCard key={state!.competency.id} />}

      <Reveal delay={0.08} className="card p-6">
        <h2 className="mb-3 text-xl font-extrabold">{t('profile.stats')}</h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl bg-[#eef3ff] p-4">
              <dt className="text-sm text-muted">{s.label}</dt>
              <dd className="text-3xl font-extrabold">{s.value}</dd>
            </div>
          ))}
        </dl>
      </Reveal>

      <Reveal delay={0.14} className="card p-6">
        <h2 className="mb-3 text-xl font-extrabold">{t('profile.achievements')}</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {ACHIEVEMENTS.map((key) => {
            const at = state!.achievements[key];
            return (
              <li key={key} className={`flex items-center gap-4 rounded-2xl p-3 ${at ? 'bg-gradient-to-br from-[#eef3ff] to-[#e6faf7]' : 'bg-[#f1f3f8]'}`}>
                <Badge kind={key} unlocked={Boolean(at)} className="h-[72px] w-16 shrink-0" />
                <div>
                  <p className="font-extrabold">{t(`achievements.${key}.title`)}</p>
                  <p className="text-sm text-muted">{t(`achievements.${key}.text`, { percent: EXCELLENT_PERCENT })}</p>
                  <p className="mt-1 text-xs font-bold text-teal-ink">{at ? t('profile.unlockedAt', { date: formatDate(at, lang) }) : t('profile.notYet')}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </Reveal>

      {!user.mustChangePassword && <PasswordForm key="password" />}

      <button type="button" className="btn btn-ghost" onClick={() => void logout()}>
        <LogOut size={18} aria-hidden />{t('profile.logout')}
      </button>

      {!user.isAdmin && <DeleteAccount />}
    </div>
  );
}

/** Компетенция конкурсанта: название, дата записи и ссылка на страницу. */
function CompetencyCard() {
  const { t } = useTranslation();
  const { lang } = useLang();
  const { state } = useStore();
  const mine = state!.competency!;
  return (
    <Reveal delay={0.04} className="card flex flex-wrap items-center justify-between gap-3 p-6">
      <div className="min-w-0">
        <h2 className="text-xl font-extrabold">{t('nav.expert')}</h2>
        <p className="mt-1 font-bold text-brand-strong [overflow-wrap:anywhere]">{pickText(mine.name, lang)}</p>
        <p className="text-sm text-muted">{t('profile.joinedAt', { date: formatDate(mine.joinedAt, lang) })}</p>
      </div>
      <Link to={`/competencies/${mine.id}`} className="btn btn-ghost !min-h-10 !py-2">{t('profile.openCompetency')}<ArrowRight size={17} aria-hidden /></Link>
    </Reveal>
  );
}

/** Телефон для связи (конкурсанта — с экспертами, эксперта — со студентами): указан при регистрации, меняется здесь. */
function PhoneForm({ expert }: { expert: boolean }) {
  const { t } = useTranslation();
  const { state, apply } = useStore();
  const current = state!.phone;
  const [phone, setPhone] = useState(current ? formatPhone(current) : '+7 ');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      apply(await api.updatePhone(phone));
      setSaved(true);
    } catch (e) {
      setError(errorCode(e));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-60 flex-1">
          <span className="mb-1 block font-semibold">{t('competencies.join.phone')}</span>
          <input className="field" name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={24} value={phone} onChange={(e) => { setPhone(e.target.value); setSaved(false); }} />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy || phone.replace(/[^\d+]/g, '') === current}>{t('common.save')}</button>
        {saved && <span role="status" className="pb-3 font-bold text-teal-ink">✓ {t('common.saved')}</span>}
      </div>
      <p className="text-sm text-muted">{t(expert ? 'profile.phoneExpert' : 'competencies.join.privacy')}</p>
      {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
    </form>
  );
}

/** Удаление своего аккаунта навсегда: подтверждается паролем. */
function DeleteAccount() {
  const { t } = useTranslation();
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const certificates = state!.certificates.length;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.deleteMe(password);
      // полная перезагрузка: ни сеанса, ни данных в памяти не остаётся
      window.location.assign('/');
    } catch (e) {
      setError(errorCode(e));
      setBusy(false);
    }
  }

  return (
    <section className="rounded-3xl border-[1.5px] border-[#f3c4bd] bg-[#fff8f6] p-6" aria-labelledby="delete-me-title">
      <h2 id="delete-me-title" className="text-lg font-extrabold text-[#a3261b]">{t('profile.delete.title')}</h2>
      <p className="mt-1 text-sm text-ink/80">{t('profile.delete.lead')}</p>
      <button type="button" className="btn mt-3 !bg-[#a3261b] text-white" onClick={() => { setOpen(true); setPassword(''); setError(null); }}>
        <Trash2 size={18} aria-hidden />{t('profile.delete.button')}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} label={t('profile.delete.title')}>
        {open && (
          <form onSubmit={(e) => void submit(e)} className="space-y-4 p-1">
            <h2 className="text-2xl font-extrabold">{t('profile.delete.ask')}</h2>
            <p>{t('profile.delete.what')}</p>
            {certificates > 0 && <p className="rounded-xl bg-[#fff0dc] p-3 font-semibold">{t('profile.delete.certificates', { n: certificates })}</p>}
            <label className="block">
              <span className="mb-1 block font-semibold">{t('profile.delete.password')}</span>
              <input className="field" name="deletePassword" type="password" autoComplete="current-password" required maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
              <button type="submit" className="btn !bg-[#a3261b] text-white" disabled={busy || !password}>{t('profile.delete.confirm')}</button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
