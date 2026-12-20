import { Lock } from 'lucide-react';
import { Suspense, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router';
import { lessonById } from '../../shared/content/lessons';
import type { Role } from '../../shared/types';
import { ErrorState, Loading, ProgressBar } from '../components/ui';
import { useLang } from '../i18n';
import { courseProgress } from '../lib/progress';
import { useStore } from '../lib/store';

// текст правил и задания — отдельным куском
const LessonFlow = lazy(() => import('../components/LessonFlow'));

export default function LessonPage() {
  const { lessonId = '' } = useParams();
  const { state } = useStore();
  const role = state!.user.role;
  if (!role) return <Navigate to="/course" replace />;
  return <LessonView key={`${role}:${lessonId}`} role={role} lessonId={lessonId} />;
}

function LessonView({ role, lessonId }: { role: Role; lessonId: string }) {
  const { t } = useTranslation();
  const { pick } = useLang();
  const { state } = useStore();
  const lesson = lessonById(lessonId);
  const p = courseProgress(state!, role);
  const index = p.ids.indexOf(lessonId);

  if (!lesson || index < 0) return <ErrorState code="not_found"><Link to="/course" className="btn btn-primary">{t('common.toCourse')}</Link></ErrorState>;

  const status = p.lessonStatus(lessonId);
  if (status === 'locked') {
    return (
      <div className="card mx-auto mt-6 flex max-w-lg flex-col items-center gap-3 p-8 text-center">
        <Lock size={40} className="text-muted" aria-hidden />
        <h1 className="text-2xl font-extrabold">{t('lesson.lockedTitle')}</h1>
        <p className="text-muted">{t('lesson.lockedText')}</p>
        <Link to="/course" className="btn btn-primary">{t('common.toCourse')}</Link>
      </div>
    );
  }

  const nextId = p.ids[index + 1];
  return (
    <article className="space-y-4">
      <nav aria-label="breadcrumb" className="text-sm font-semibold">
        <Link to="/course" className="text-brand-strong">{t('nav.course')}</Link>
        <span className="mx-2 text-muted">/</span>
        <span>{pick(lesson.title)}</span>
      </nav>

      <header className="flex items-center gap-5">
        <img src="/img/books.webp" alt="" width={132} height={115} className="hidden h-16 w-auto mix-blend-multiply sm:block" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold sm:text-3xl">{pick(lesson.title)}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="min-w-40 max-w-xl flex-1">
              <ProgressBar value={Math.round((p.done.size * 100) / p.ids.length)} label={t('course.progress')} />
            </div>
            <span className="text-sm font-semibold">{t('lesson.of', { n: index + 1, total: p.ids.length })}</span>
            {status === 'done' && <span className="rounded-full bg-[#d8f5f1] px-3 py-1 text-sm font-bold text-teal-ink">✓ {t('lesson.completed')}</span>}
          </div>
        </div>
      </header>

      <Suspense fallback={<Loading />}>
        <LessonFlow role={role} lesson={lesson} done={status === 'done'} nextId={nextId} />
      </Suspense>
    </article>
  );
}
