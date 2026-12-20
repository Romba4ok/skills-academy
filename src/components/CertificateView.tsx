/** Сертификат на экране и кнопка скачивания PDF: общее для ученика и администратора. */
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RULES_EDITION, percentOf, seasonYear } from '../../shared/config';
import type { Certificate } from '../../shared/types';
import { formatDate, useLang } from '../i18n';
import { useStore } from '../lib/store';
import { Mountains } from './art';

export function CertificatePreview({ certificate: cert }: { certificate: Certificate }) {
  const { t } = useTranslation();
  const { lang } = useLang();
  return (
    <div data-certificate className="relative isolate overflow-hidden rounded-2xl border-[1.5px] border-[#1d3f8f] px-4 pb-28 pt-8 text-center">
      <Mountains snow={false} className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-24 w-full" />
      <h1 className="text-3xl font-extrabold uppercase tracking-wide sm:text-5xl">{t('cert.title')}</h1>
      <p className="mt-1 text-lg">{t('cert.heading')}</p>
      <p className="mx-auto mt-6 max-w-xl break-words border-b border-ink pb-3 text-2xl font-extrabold sm:text-3xl">{cert.fullName}</p>
      <p className="mt-3 text-xl font-semibold">WorldSkills Kazakhstan {seasonYear(cert.issuedAt)}</p>
      <p className="text-sm text-muted">{t('landing.edition', { edition: RULES_EDITION })}</p>
      <p className="mt-4 flex flex-wrap justify-center gap-3">
        <span className="rounded-full bg-[#dfe9ff] px-5 py-2">{t('cert.course')}: <strong>{t(`roles.${cert.role}`)}</strong></span>
        <span className="rounded-full bg-[#d5f5f1] px-5 py-2">{t('cert.result')}: <strong>{percentOf(cert.correct, cert.total)}%</strong></span>
      </p>
      <dl className="mt-5 flex flex-wrap justify-center gap-x-10 gap-y-2">
        <div><dt className="text-xs text-muted">{t('cert.issued')}</dt><dd className="font-bold">{formatDate(cert.issuedAt, lang)}</dd></div>
        <div><dt className="text-xs text-muted">{t('cert.number')}</dt><dd className="font-bold">{cert.number}</dd></div>
      </dl>
    </div>
  );
}

export function CertificateDownload({ certificate }: { certificate: Certificate }) {
  const { t } = useTranslation();
  const { state } = useStore();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const { renderCertificate } = await import('../certificate/CertificatePdf');
      const verifyUrl = `${state!.publicUrl ?? window.location.origin}/verify/${certificate.number}`;
      const blob = await renderCertificate({ certificate, verifyUrl });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `certificate-${certificate.number}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-primary !px-10" disabled={busy} onClick={() => void download()}>
        <Download size={19} aria-hidden />{t(busy ? 'cert.preparing' : 'cert.download')}
      </button>
      {failed && <p role="alert" className="basis-full text-center font-semibold text-[#a3261b]">{t('cert.pdfError')}</p>}
    </>
  );
}
