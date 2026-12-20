import { BadgeCheck, SearchX } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { seasonYear } from '../../shared/config';
import type { ApiErrorCode } from '../../shared/types';
import { ErrorState, Loading, Reveal } from '../components/ui';
import { formatDate, useLang } from '../i18n';
import { api, errorCode, type Verification } from '../lib/api';

export default function Verify() {
  const { number = '' } = useParams();
  const { t } = useTranslation();
  const { lang } = useLang();
  const [data, setData] = useState<Verification | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setData(null);
    try {
      setData(await api.verify(number));
    } catch (e) {
      setError(errorCode(e));
    }
  }, [number]);
  useEffect(() => void load(), [load]);

  if (error === 'not_found') {
    return (
      <div role="alert" className="card mx-auto my-10 flex max-w-lg flex-col items-center gap-3 p-8 text-center">
        <SearchX size={44} className="text-[#a3261b]" aria-hidden />
        <h1 className="text-2xl font-extrabold">{t('verify.invalid')}</h1>
        <p className="break-all text-muted">{number}</p>
      </div>
    );
  }
  if (error) return <ErrorState code={error} onRetry={() => void load()} />;
  if (!data) return <Loading />;

  const rows = [
    [t('cert.holder'), data.fullName],
    [t('cert.course'), t(`roles.${data.role}`)],
    [t('cert.result'), `${data.percent}%`],
    ['WorldSkills Kazakhstan', String(seasonYear(data.issuedAt))],
    [t('cert.issued'), formatDate(data.issuedAt, lang)],
    [t('cert.number'), data.number],
  ];
  return (
    <Reveal className="card mx-auto my-10 max-w-lg p-8">
      <div className="mb-5 flex flex-col items-center gap-2 text-center">
        <BadgeCheck size={52} className="text-teal-ink" aria-hidden />
        <p className="text-sm font-semibold text-muted">{t('verify.title')}</p>
        <h1 className="text-2xl font-extrabold">{t('verify.valid')}</h1>
      </div>
      <dl className="divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-bold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-muted">{t('verify.note')} {t('cert.disclaimer')}</p>
    </Reveal>
  );
}
