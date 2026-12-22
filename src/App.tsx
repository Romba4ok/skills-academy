import { MotionConfig } from 'motion/react';
import { Component, Suspense, lazy, useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router';
import { AutoLayout, OpenOrAuth, PublicLayout, RequireAuth, Toasts } from './components/layouts';
import { ErrorState, Loading } from './components/ui';
import { StoreProvider } from './lib/store';
import Attempt from './pages/Attempt';
import Auth from './pages/Auth';
import CertificatePage from './pages/Certificate';
import Competencies, { CompetenciesEntry } from './pages/Competencies';
import CompetencyPage from './pages/CompetencyPage';
import Course from './pages/Course';
import Exam from './pages/Exam';
import Expert from './pages/Expert';
import Landing from './pages/Landing';
import LessonPage from './pages/Lesson';
import Profile from './pages/Profile';
import Verify from './pages/Verify';

// текст правил — отдельным куском, чтобы не тормозить первую загрузку
const Rules = lazy(() => import('./pages/Rules'));
const AdminPassword = lazy(() => import('./pages/AdminPassword'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const AdminCompetencies = lazy(() => import('./pages/AdminCompetencies'));
const AdminCompetencyPage = lazy(() => import('./pages/AdminCompetencies').then((m) => ({ default: m.AdminCompetencyPage })));

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="card mx-auto my-10 max-w-md p-8 text-center">
      <p className="text-6xl font-extrabold text-brand-strong">404</p>
      <h1 className="my-3 text-2xl font-extrabold">{t('errors.pageTitle')}</h1>
      <Link to="/" className="btn btn-primary">{t('common.toHome')}</Link>
    </div>
  );
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <ErrorState code="server_error" onRetry={() => window.location.reload()} /> : this.props.children;
  }
}

export default function App() {
  return (
    <Boundary>
      <MotionConfig reducedMotion="user">
        <StoreProvider>
          <BrowserRouter>
            <ScrollTop />
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route index element={<Landing />} />
                  <Route path="auth" element={<Auth />} />
                  <Route path="verify/:number" element={<Verify />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
                <Route element={<AutoLayout />}>
                  <Route path="rules" element={<Rules />} />
                </Route>
                <Route element={<OpenOrAuth />}>
                  <Route path="competencies/all" element={<Competencies />} />
                  <Route path="competencies/:id" element={<CompetencyPage />} />
                </Route>
                <Route element={<RequireAuth />}>
                  <Route path="course" element={<Course />} />
                  <Route path="course/lesson/:lessonId" element={<LessonPage />} />
                  <Route path="competencies" element={<CompetenciesEntry />} />
                  <Route path="expert" element={<Expert />} />
                  <Route path="exam" element={<Exam />} />
                  <Route path="exam/:attemptId" element={<Attempt />} />
                  <Route path="certificate" element={<CertificatePage />} />
                  <Route path="profile" element={<Profile />} />
                </Route>
                <Route element={<RequireAuth admin />}>
                  <Route path="admin" element={<Dashboard section="overview" />} />
                  <Route path="admin/learning" element={<Dashboard section="learning" />} />
                  <Route path="admin/exams" element={<Dashboard section="exams" />} />
                  <Route path="admin/certificates" element={<Dashboard section="certificates" />} />
                  <Route path="admin/people" element={<Dashboard section="people" />} />
                  <Route path="admin/competencies" element={<AdminCompetencies />} />
                  <Route path="admin/competencies/:id" element={<AdminCompetencyPage />} />
                  <Route path="admin/competencies/:id/preview" element={<CompetencyPage />} />
                  <Route path="admin/password" element={<AdminPassword />} />
                </Route>
              </Routes>
            </Suspense>
            <Toasts />
          </BrowserRouter>
        </StoreProvider>
      </MotionConfig>
    </Boundary>
  );
}
