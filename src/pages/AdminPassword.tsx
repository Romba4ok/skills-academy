import { useTranslation } from 'react-i18next';
import { PasswordForm } from '../components/PasswordForm';
import { useStore } from '../lib/store';

export default function AdminPassword() {
  const { t } = useTranslation();
  const { state } = useStore();
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {state!.user.mustChangePassword && (
        <p role="alert" className="rounded-2xl bg-[#fff0dc] p-4 font-semibold">{t('profile.mustChange')}</p>
      )}
      <PasswordForm />
    </div>
  );
}
