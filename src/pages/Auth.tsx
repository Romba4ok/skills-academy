import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { ROLES, isRole, type ApiErrorCode, type Role } from '../../shared/types';
import { Mountains } from '../components/art';
import { Reveal } from '../components/ui';
import { api, errorCode } from '../lib/api';
import { useStore } from '../lib/store';

export default function Auth() {
  const { t } = useTranslation();
  const { state, apply } = useStore();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const isLogin = params.get('mode') === 'login';
  const [role, setRole] = useState<Role>(isRole(params.get('role')) ? (params.get('role') as Role) : 'competitor');
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);

  // только внутренние пути — без перенаправления на чужие сайты
  const next = params.get('next');
  const target = next?.startsWith('/') && !next.startsWith('//') ? next : '/course';
  if (state) return <Navigate to={target} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const login = String(form.get('login') ?? '');
    const password = String(form.get('password') ?? '');
    setBusy(true);
    setError(null);
    try {
      apply(
        isLogin
          ? await api.login({ login, password })
          : await api.register({ login, password, role, fullName: String(form.get('fullName') ?? ''), phone: String(form.get('phone') ?? '') }),
      );
      navigate(target, { replace: true });
    } catch (e) {
      setError(errorCode(e));
      setBusy(false);
    }
  }

  const toggle = () => {
    const q = new URLSearchParams(params);
    if (isLogin) q.delete('mode');
    else q.set('mode', 'login');
    setError(null);
    setParams(q, { replace: true });
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <Reveal>
        <div className="card overflow-hidden">
          <div className="relative h-28 bg-gradient-to-b from-[#dce9ff] to-white">
            <Mountains className="absolute inset-0 size-full" />
          </div>
          <form onSubmit={(e) => void submit(e)} className="space-y-4 p-6 sm:p-8">
            <div>
              <h1 className="text-3xl font-extrabold">{t(isLogin ? 'auth.loginTitle' : 'auth.registerTitle')}</h1>
              <p className="mt-2 text-muted">{t('auth.lead')}</p>
            </div>
            {!isLogin && (
              <>
                <label className="block">
                  <span className="mb-1 block font-semibold">{t('auth.fullName')}</span>
                  <input className="field" name="fullName" autoComplete="name" required minLength={2} maxLength={100} />
                  <span className="mt-1 block text-sm text-muted">{t('auth.fullNameHint')}</span>
                </label>
                <fieldset>
                  <legend className="mb-1 font-semibold">{t('auth.role')}</legend>
                  <div className="grid grid-cols-2 gap-3">
                    {ROLES.map((r) => (
                      <label key={r} className={`flex min-h-12 items-center gap-2 rounded-2xl border-[1.5px] px-4 font-semibold ${role === r ? 'border-brand bg-[#eef3ff]' : 'border-line'}`}>
                        <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} />
                        {t(`roles.${r}`)}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
            {!isLogin && (
              // телефон нужен для связи: конкурсанта — с экспертами, эксперта — со студентами его компетенции
              <label className="block">
                <span className="mb-1 block font-semibold">{t('auth.phone')}</span>
                <input className="field" name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={24} defaultValue="+7 " />
                <span className="mt-1 block text-sm text-muted">{t(role === 'expert' ? 'auth.phoneHintExpert' : 'auth.phoneHint')}</span>
              </label>
            )}
            <label className="block">
              <span className="mb-1 block font-semibold">{t('auth.login')}</span>
              <input className="field" name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={64} />
              {!isLogin && <span className="mt-1 block text-sm text-muted">{t('auth.loginHint')}</span>}
            </label>
            <label className="block">
              <span className="mb-1 block font-semibold">{t('auth.password')}</span>
              <input className="field" name="password" type="password" autoComplete={isLogin ? 'current-password' : 'new-password'} required minLength={isLogin ? 1 : 8} maxLength={128} />
              {!isLogin && <span className="mt-1 block text-sm text-muted">{t('auth.passwordHint')}</span>}
            </label>
            {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>
              {t(isLogin ? 'auth.submitLogin' : 'auth.submitRegister')}
            </button>
            {isLogin && <p className="text-center text-sm text-muted">{t('auth.forgot')}</p>}
            <button type="button" onClick={toggle} className="w-full py-2 font-semibold text-brand-strong">
              {t(isLogin ? 'auth.toRegister' : 'auth.toLogin')}
            </button>
            {!isLogin && <p className="text-center text-sm text-muted">{t('auth.privacy')}</p>}
          </form>
        </div>
      </Reveal>
    </div>
  );
}
