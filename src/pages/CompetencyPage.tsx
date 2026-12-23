import { ArrowLeft, CircleCheck, CircleX, Compass, Pencil } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import type { ApiErrorCode, CompetencyDetail } from '../../shared/types';
import { CompetencyLayout } from '../components/competencies/CompetencyLayout';
import { JoinDialog } from '../components/competencies/JoinDialog';
import { ErrorState, Loading } from '../components/ui';
import { api, errorCode } from '../lib/api';
import { useStore } from '../lib/store';

/** Страница компетенции в режиме просмотра. Эксперт настраивает её в панели «Моя компетенция» в таком же виде. */
export default function CompetencyPage() {
  const { t } = useTranslation();
  const { state } = useStore();
  const { id = '' } = useParams();
  const [data, setData] = useState<CompetencyDetail | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [joining, setJoining] = useState(false);

  const guest = !state;
  // администратор смотрит страницу внутри своего кабинета и возвращается к её редактору
  const admin = Boolean(state?.user.isAdmin);
  const returnTo = admin ? `/admin/competencies/${id}` : state?.expertOf.some((c) => c.id === id) ? `/expert?c=${id}` : null;
  // из просмотра «как видят студенты» возвращаемся к редактору, иначе — в каталог
  const backTo = returnTo ?? '/competencies/all';
  const backLabel = returnTo ? 'common.back' : 'competencies.back';
  const load = useCallback(() => {
    setError(null);
    setData(null);
    // гость видит описание и фото; эксперты, контакты и материалы — после входа и записи
    (guest
      ? api.publicCompetency(id).then((p): CompetencyDetail => ({ ...p, archived: false, experts: [], mine: false, files: null, links: null }))
      : api.competency(id)
    ).then(setData, (e) => setError(errorCode(e)));
  }, [id, guest]);
  useEffect(load, [load]);

  if (error) return <ErrorState code={error} onRetry={load}><Link to={backTo} className="btn btn-ghost">{t(backLabel)}</Link></ErrorState>;
  if (!data) return <Loading />;

  const student = state?.user.role === 'competitor';
  const chosen = state?.competency ?? null;
  const mine = data.mine && student;
  const editable = Boolean(state?.expertOf.some((c) => c.id === data.id));
  const pill = 'inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 font-bold shadow-card';

  return (
    <>
      <CompetencyLayout
        data={data}
        slots={{
          guest,
          header: !mine && (
            <Link to={backTo} className="inline-flex items-center gap-2 text-sm font-semibold text-brand-strong">
              <ArrowLeft size={16} aria-hidden />{t(backLabel)}
            </Link>
          ),
          actions: (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                {mine && <p className={`${pill} text-teal-ink`}><CircleCheck size={18} aria-hidden />{t('competencies.joined')}</p>}
                {!mine && data.enrollmentOpen && <p className={`${pill} text-teal-ink`}><CircleCheck size={18} aria-hidden />{t('competencies.open')}</p>}
                {!mine && !data.enrollmentOpen && <p className={`${pill} text-muted`}><CircleX size={18} aria-hidden />{t('competencies.closed')}</p>}
              </div>
              <div className="mt-1 flex flex-wrap gap-3">
                {mine && <Link to="/competencies/all" className="btn btn-ghost !bg-white"><Compass size={18} aria-hidden />{t('competencies.browse')}</Link>}
                {guest && data.enrollmentOpen && (
                  <Link to={`/auth?next=${encodeURIComponent(`/competencies/${data.id}`)}`} className="btn btn-primary">{t('competencies.guestJoin')}</Link>
                )}
                {student && !mine && data.enrollmentOpen && (
                  <button type="button" className="btn btn-primary" onClick={() => setJoining(true)}>
                    {t(chosen ? 'competencies.switchTo' : 'competencies.choose')}
                  </button>
                )}
                {editable && <Link to={`/expert?c=${data.id}`} className="btn btn-primary"><Pencil size={18} aria-hidden />{t('competencies.editPage')}</Link>}
              </div>
            </>
          ),
        }}
      />
      <JoinDialog target={joining ? data : null} current={chosen} onClose={() => setJoining(false)} />
    </>
  );
}
