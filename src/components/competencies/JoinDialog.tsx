import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { ApiErrorCode, Competency, L } from '../../../shared/types';
import { useLang } from '../../i18n';
import { api, errorCode } from '../../lib/api';
import { formatPhone, pickText } from '../../lib/competency';
import { useStore } from '../../lib/store';
import { Modal } from '../ui';

/** Запись в компетенцию или смена: нужен номер телефона, его увидят эксперты компетенции и организатор. */
export function JoinDialog({ target, current, onClose }: { target: Competency | null; current: { name: L } | null; onClose: () => void }) {
  const { t } = useTranslation();
  const changing = Boolean(current);
  return (
    <Modal open={Boolean(target)} onClose={onClose} label={t(changing ? 'competencies.join.titleChange' : 'competencies.join.titleJoin')}>
      {target && <JoinForm key={target.id} target={target} current={current} onClose={onClose} />}
    </Modal>
  );
}

function JoinForm({ target, current, onClose }: { target: Competency; current: { name: L } | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const { state, apply } = useStore();
  const navigate = useNavigate();
  // телефон указан при регистрации; спрашиваем только у прежних аккаунтов, где его нет
  const known = state?.phone ?? null;
  const [phone, setPhone] = useState('+7 ');
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const first = !state?.competency;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      apply(await api.chooseCompetency(target.id, known ? undefined : phone));
      onClose();
      navigate(first ? '/course' : `/competencies/${target.id}`);
    } catch (e) {
      setError(errorCode(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      <h2 className="text-2xl font-extrabold">{t(current ? 'competencies.join.titleChange' : 'competencies.join.titleJoin')}</h2>
      <p className="text-lg font-bold text-brand-strong">{pickText(target.name, lang)}</p>
      {current && (
        <p className="rounded-xl bg-[#fff0dc] p-3 text-sm font-semibold">
          {t('competencies.join.changeWarn', { from: pickText(current.name, lang) })}
        </p>
      )}
      {known ? (
        <p data-known-phone className="rounded-xl bg-[#eef3ff] p-3">
          {t('competencies.join.phoneKnown', { phone: formatPhone(known) })}
        </p>
      ) : (
        <label className="block">
          <span className="mb-1 block font-semibold">{t('competencies.join.phone')}</span>
          <input className="field" name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={24} value={phone} onChange={(e) => setPhone(e.target.value)} />
          <span className="mt-1 block text-sm text-muted">{t('competencies.join.phoneHint')}</span>
        </label>
      )}
      {!known && <p className="text-sm text-muted">{t('competencies.join.privacy')}</p>}
      {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {t(current ? 'competencies.join.confirmChange' : 'competencies.join.confirmJoin')}
        </button>
      </div>
    </form>
  );
}
