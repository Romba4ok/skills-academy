import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiErrorCode } from '../../shared/types';
import { api, errorCode } from '../lib/api';
import { useStore } from '../lib/store';

export function PasswordForm() {
  const { t } = useTranslation();
  const { apply } = useStore();
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      apply(await api.changePassword({ current: String(form.get('current')), next: String(form.get('next')) }));
      element.reset();
      setDone(true);
    } catch (e) {
      setError(errorCode(e));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={(e) => void submit(e)} data-password className="card space-y-4 p-6">
      <h2 className="text-xl font-extrabold">{t('profile.password')}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block font-semibold">{t('profile.currentPassword')}</span>
          <input className="field" type="password" name="current" autoComplete="current-password" required maxLength={128} />
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold">{t('profile.newPassword')}</span>
          <input className="field" type="password" name="next" autoComplete="new-password" required minLength={8} maxLength={128} />
          <span className="mt-1 block text-sm text-muted">{t('auth.passwordHint')}</span>
        </label>
      </div>
      {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
      {done && <p role="status" className="font-bold text-teal-ink">✓ {t('profile.passwordChanged')}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy}>{t('profile.changePassword')}</button>
    </form>
  );
}
