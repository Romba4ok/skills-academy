import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { ApiErrorCode, Role } from '../../shared/types';
import { api, errorCode } from '../lib/api';
import { useStore } from '../lib/store';

const CARDS = [
  { role: 'competitor', desc: 'competitorDesc', tint: 'from-[#ccecfb] to-[#e8f6ff]' },
  { role: 'expert', desc: 'expertDesc', tint: 'from-[#ded7ff] to-[#f1eeff]' },
] as const;

export function RoleCards() {
  const { t } = useTranslation();
  const { state, apply } = useStore();
  const navigate = useNavigate();
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState<Role | null>(null);

  async function choose(role: Role) {
    if (!state) {
      navigate(`/auth?role=${role}`);
      return;
    }
    setBusy(role);
    try {
      apply(await api.updateMe({ role }));
      navigate('/course');
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {error && <p role="alert" className="mb-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
      <div className="grid gap-5 md:grid-cols-2">
        {CARDS.map(({ role, desc, tint }) => (
          <motion.article
            key={role}
            whileHover={{ scale: 1.02, y: -4 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
            className={`card flex overflow-hidden bg-gradient-to-br ${tint} hover:shadow-lift`}
          >
            <img src={`/img/${role}.webp`} alt="" className="w-[42%] shrink-0 self-stretch object-cover object-bottom [mask-image:linear-gradient(to_right,black_78%,transparent)]" />
            <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-3 py-6 pl-1 pr-4">
              <h3 className="text-xl font-extrabold sm:text-3xl">{t(`roles.${role}`)}</h3>
              <p className="text-sm font-medium text-ink/85 sm:text-base">{t(`landing.${desc}`)}</p>
              <button type="button" className="btn btn-primary !px-4" disabled={busy === role} onClick={() => void choose(role)}>
                {t('landing.startCourse')}
                <ArrowRight size={18} aria-hidden />
              </button>
            </div>
          </motion.article>
        ))}
      </div>
    </>
  );
}
