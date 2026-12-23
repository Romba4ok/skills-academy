import { ExternalLink, Link2, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { TEXT_LIMITS } from '../../../shared/content/competencies';
import type { ApiErrorCode, CompetencyLink } from '../../../shared/types';

/** Адрес без протокола и хвоста: видно, куда ведёт ссылка. */
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/** Полезные ссылки в материалах. Открываются в новой вкладке без передачи адреса страницы. */
export function LinkList({ links, onRemove }: { links: CompetencyLink[]; onRemove?: (id: string) => void }) {
  const { t } = useTranslation();
  if (!links.length) return null;
  return (
    <section aria-labelledby="links-title">
      <h3 id="links-title" className="mb-3 text-base font-extrabold">{t('competencies.links.title')}</h3>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {links.map((l) => (
          <li key={l.id} data-link className="flex min-w-0 items-start gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_6px_18px_rgba(53,108,255,0.06)]">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#e0f4ff] text-[#0b6aa8]"><Link2 size={22} aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 font-bold leading-snug text-brand-strong hover:underline [overflow-wrap:anywhere]">
                {l.title}<ExternalLink size={14} className="mt-1 shrink-0" aria-hidden />
              </a>
              <p className="text-sm text-muted [overflow-wrap:anywhere]">{hostOf(l.url)}</p>
              {l.description && <p className="mt-1 text-sm text-ink/80 [overflow-wrap:anywhere]">{l.description}</p>}
            </div>
            {onRemove && (
              <button type="button" onClick={() => onRemove(l.id)} aria-label={t('competencies.links.remove', { title: l.title })} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-[#ffe9e6] hover:text-[#a3261b]">
                <Trash2 size={17} aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LinkForm({ onAdd }: { onAdd: (link: { title: string; url: string; description: string }) => Promise<ApiErrorCode | null> }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const failed = await onAdd({ title, url, description });
    setError(failed);
    if (!failed) {
      setTitle('');
      setUrl('');
      setDescription('');
    }
    setBusy(false);
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3 rounded-2xl bg-[#eef3ff] p-4 [&_.field]:w-full [&_.field]:min-w-0">
      <h3 className="text-lg font-extrabold">{t('competencies.links.add')}</h3>
      <label className="block">
        <span className="mb-1 block font-semibold">{t('competencies.links.url')}</span>
        <input className="field" name="url" type="url" inputMode="url" required maxLength={TEXT_LIMITS.url} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
      </label>
      <label className="block">
        <span className="mb-1 block font-semibold">{t('competencies.links.name')}</span>
        <input className="field" name="linkTitle" required minLength={2} maxLength={TEXT_LIMITS.link} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="block">
        <span className="mb-1 block font-semibold">{t('competencies.expert.description')}</span>
        <input className="field" name="linkDescription" maxLength={TEXT_LIMITS.description} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy}><Plus size={18} aria-hidden />{t('competencies.links.addButton')}</button>
    </form>
  );
}
