import { motion } from 'motion/react';
import { ExternalLink, House } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { percentOf } from '../../shared/config';
import { Mountains, Trophy } from '../components/art';
import { CertificateDownload, CertificatePreview } from '../components/CertificateView';
import { Reveal, Ring } from '../components/ui';
import { formatDate, useLang } from '../i18n';
import { useStore } from '../lib/store';

export default function CertificatePage() {
  const { t } = useTranslation();
  const { lang } = useLang();
  const { state } = useStore();
  const [picked, setPicked] = useState<string | null>(null);

  const list = state!.certificates;
  const cert = list.find((c) => c.number === picked) ?? list.find((c) => c.role === state!.user.role) ?? list[0];

  if (!cert) {
    return (
      <div className="card mx-auto flex max-w-lg flex-col items-center gap-4 p-8 text-center">
        <Trophy className="h-32 w-28 opacity-40 grayscale" />
        <h1 className="text-3xl font-extrabold">{t('cert.title')}</h1>
        <p className="text-muted">{t('cert.none')}</p>
        <Link to="/exam" className="btn btn-primary">{t('nav.exam')}</Link>
      </div>
    );
  }

  const percent = percentOf(cert.correct, cert.total);
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Reveal className="relative flex flex-wrap items-center justify-center gap-6 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#cfe4ff] to-[#ddd6ff] p-6 shadow-card sm:justify-between sm:px-10">
        <Mountains className="pointer-events-none absolute inset-0 size-full opacity-40" />
        <motion.div className="relative" initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring' }}>
          <Trophy className="h-32 w-28 drop-shadow-xl" />
        </motion.div>
        <p className="relative text-center text-3xl font-extrabold sm:text-4xl">{t('course.certificateReady')}</p>
        <div className="relative rounded-full bg-white p-1.5">
          <Ring value={percent} size={120}><p className="text-3xl font-extrabold">{percent}%</p></Ring>
        </div>
      </Reveal>

      <Reveal delay={0.1} className="card p-3 sm:p-4">
        <CertificatePreview certificate={cert} />
      </Reveal>

      <div className="flex flex-wrap justify-center gap-3">
        <CertificateDownload key={cert.number} certificate={cert} />
        <Link to="/" className="btn btn-ghost !px-10"><House size={19} aria-hidden />{t('common.toHome')}</Link>
      </div>
      <p className="text-center text-sm text-muted">{t('cert.disclaimer')}</p>
      <p className="text-center">
        <Link to={`/verify/${cert.number}`} className="inline-flex items-center gap-1.5 font-bold text-brand-strong">
          {t('cert.verify')}<ExternalLink size={15} aria-hidden />
        </Link>
      </p>

      {list.length > 1 && (
        <section className="card p-5">
          <h2 className="mb-2 font-extrabold">{t('cert.all')}</h2>
          <ul className="space-y-2">
            {list.map((c) => (
              <li key={c.number}>
                <button type="button" aria-pressed={c.number === cert.number} onClick={() => setPicked(c.number)} className={`flex w-full flex-wrap justify-between gap-2 rounded-xl px-4 py-3 text-left ${c.number === cert.number ? 'bg-[#e6eeff] font-bold' : 'hover:bg-[#f2f5ff]'}`}>
                  <span>{t(`roles.${c.role}`)} · {formatDate(c.issuedAt, lang)}</span>
                  <span>{c.number}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-center text-sm text-muted">{t('cert.nameNote')}</p>
    </div>
  );
}
