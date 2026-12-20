/** Карточка участника: уроки, попытки, сертификаты и выдача временного пароля. */
import { ArrowLeft, Award, Copy, KeyRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { lessonById } from '../../../shared/content/lessons';
import type { AdminUser, AdminUserDetail, ApiErrorCode, Certificate } from '../../../shared/types';
import { formatDate, useLang } from '../../i18n';
import { api, errorCode } from '../../lib/api';
import { ErrorState, Loading, Reveal } from '../ui';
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
    </div>
  );
}
