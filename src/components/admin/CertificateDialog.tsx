import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Certificate } from '../../../shared/types';
import { CertificateDownload, CertificatePreview } from '../CertificateView';
import { Modal } from '../ui';

export function CertificateDialog({ certificate, onClose }: { certificate: Certificate | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Modal wide open={Boolean(certificate)} onClose={onClose} label={t('cert.title')}>
      {certificate && (
        <>
          <div className="mb-3 flex justify-end">
            <button type="button" onClick={onClose} aria-label={t('nav.close')} className="grid size-11 place-items-center rounded-xl bg-[#eaf0ff]">
              <X aria-hidden />
            </button>
          </div>
          <CertificatePreview certificate={certificate} />
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <CertificateDownload certificate={certificate} />
          </div>
        </>
      )}
    </Modal>
  );
}
