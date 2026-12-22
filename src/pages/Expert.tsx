import { Eye } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router';
import type { ApiErrorCode, ExpertPanel } from '../../shared/types';
import { PageEditor, StudentsTable } from '../components/competencies/PageEditor';
import { ErrorState, Loading, Reveal } from '../components/ui';
import { useLang } from '../i18n';
import { api, errorCode } from '../lib/api';
import { pickText } from '../lib/competency';
import { useStore } from '../lib/store';

type Tab = 'page' | 'students';

/** Панель эксперта, закреплённого за компетенцией: страница в том же виде, что видят студенты, и список студентов. */
export default function Expert() {
  const { t } = useTranslation();
  const { lang } = useLang();
  const { state } = useStore();
  const [params, setParams] = useSearchParams();
  const mine = state!.expertOf;
  const current = mine.find((c) => c.id === params.get('c')) ?? mine[0];
  const [tab, setTab] = useState<Tab>('page');
  const [panel, setPanel] = useState<ExpertPanel | null>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const id = current?.id;

  const load = useCallback(() => {
    if (!id) return;
    setError(null);
    setPanel(null);
    api.expertPanel(id).then(setPanel, (e) => setError(errorCode(e)));
  }, [id]);
  useEffect(load, [load]);

  if (!current) return <Navigate to="/course" replace />;
  if (error) return <ErrorState code={error} onRetry={load} />;

  const tabs: Tab[] = ['page', 'students'];
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold sm:text-4xl">{t('competencies.expert.title')}</h1>
          <p className="mt-1 max-w-3xl text-lg text-muted">{t('competencies.expert.lead')}</p>
        </div>
        <Link to={`/competencies/${current.id}`} className="btn btn-ghost !min-h-10 !py-2">
          <Eye size={17} aria-hidden />{t('competencies.expert.viewAsStudent')}
        </Link>
      </header>

      {mine.length > 1 && (
        <div role="group" aria-label={t('competencies.expert.pick')} className="flex flex-wrap gap-2">
          {mine.map((c) => (
            <button key={c.id} type="button" aria-pressed={c.id === current.id} onClick={() => setParams({ c: c.id })} className={`btn !min-h-10 !py-2 ${c.id === current.id ? 'btn-primary' : 'btn-ghost'}`}>
              {pickText(c.name, lang)}
            </button>
          ))}
        </div>
      )}

      <div role="group" aria-label={t('competencies.expert.title')} className="flex flex-wrap gap-2">
        {tabs.map((k) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`btn !min-h-11 !py-2 ${tab === k ? 'btn-primary' : 'btn-ghost'}`}>
            {t(`competencies.expert.tabs.${k}`)}
            {k === 'students' && panel ? ` · ${panel.students.length}` : ''}
          </button>
        ))}
      </div>

      {!panel ? <Loading /> : (
        // вкладки не размонтируются: недописанный текст не теряется при переключении
        <Reveal key={current.id}>
          <div hidden={tab !== 'page'}><PageEditor panel={panel} onChange={setPanel} /></div>
          <div hidden={tab !== 'students'}><StudentsTable panel={panel} /></div>
        </Reveal>
      )}
    </div>
  );
}
