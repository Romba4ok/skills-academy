import { Download, File as FileIcon, FileImage, FileSpreadsheet, FileText, Presentation, Trash2 } from 'lucide-react';
import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { FILE_KINDS } from '../../../shared/content/competencies';
import type { CompetencyFile } from '../../../shared/types';
import { fileUrl, photoUrl } from '../../lib/api';
import { formatSize } from '../../lib/competency';

/** Значок и цвет по формату файла. */
function formatOf(name: string): { Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>; tint: string; label: string } {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return { Icon: FileText, tint: 'bg-[#ffe3df] text-[#c23a2b]', label: 'PDF' };
  if (['doc', 'docx', 'odt'].includes(ext)) return { Icon: FileText, tint: 'bg-[#e0e9ff] text-[#2458e8]', label: ext.toUpperCase() };
  if (['xls', 'xlsx', 'ods'].includes(ext)) return { Icon: FileSpreadsheet, tint: 'bg-[#d8f5ef] text-[#00877d]', label: ext.toUpperCase() };
  if (['ppt', 'pptx'].includes(ext)) return { Icon: Presentation, tint: 'bg-[#ffe8cc] text-[#b35d00]', label: ext.toUpperCase() };
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return { Icon: FileImage, tint: 'bg-[#e9e3ff] text-[#5a47d6]', label: ext.toUpperCase() };
  return { Icon: ext === 'txt' ? FileText : FileIcon, tint: 'bg-[#eef1f8] text-[#566b85]', label: ext.toUpperCase() || 'FILE' };
}

/** Библиотека материалов: карточки по видам. Кнопка удаления есть только у эксперта: ей нужен onRemove. */
export function FileList({ competencyId, files, onRemove, compact = false }: { competencyId: string; files: CompetencyFile[]; onRemove?: (id: string) => void; compact?: boolean }) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState<string | null>(null);
  return (
    <div className="space-y-7">
      {FILE_KINDS.map((kind) => {
        const group = files.filter((f) => f.kind === kind);
        if (!group.length) return null;
        return (
          <section key={kind} aria-labelledby={`kind-${kind}`}>
            <h3 id={`kind-${kind}`} className={`mb-3 font-extrabold ${compact ? 'text-base' : 'text-lg'}`}>{t(`competencies.kinds.${kind}`)}</h3>
            {/* колонки minmax(0,1fr): длинное имя файла не раздувает карточку */}
            <ul className={`grid gap-3 ${compact ? 'grid-cols-[minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)] sm:grid-cols-[repeat(2,minmax(0,1fr))] xl:grid-cols-[repeat(3,minmax(0,1fr))]'}`}>
              {group.map((f) => {
                const { Icon, tint, label } = formatOf(f.name);
                return (
                  <li key={f.id} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_6px_18px_rgba(53,108,255,0.06)] transition-shadow hover:shadow-[0_10px_26px_rgba(53,108,255,0.12)]">
                    <div className="flex items-start gap-3">
                      {f.kind === 'photo' ? (
                        <img src={photoUrl(competencyId, f.id)} alt="" loading="lazy" className="size-12 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${tint}`}><Icon size={24} aria-hidden /></span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-bold leading-snug [overflow-wrap:anywhere]">{f.name}</p>
                        <p className="mt-0.5 text-sm text-muted">
                          {[label, formatSize(f.size), f.year ? t('competencies.yearOf', { year: f.year }) : null].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </div>
                    {f.description && <p className="text-sm text-ink/80 [overflow-wrap:anywhere]">{f.description}</p>}
                    <div className="mt-auto flex flex-wrap gap-2">
                      <a href={fileUrl(competencyId, f.id)} download className="btn btn-primary !min-h-10 !py-2">
                        <Download size={17} aria-hidden />{t('competencies.download')}
                      </a>
                      {onRemove && (
                        confirm === f.id ? (
                          <button type="button" className="btn !min-h-10 !bg-[#a3261b] !py-2 text-white" onClick={() => { setConfirm(null); onRemove(f.id); }} onBlur={() => setConfirm(null)} autoFocus>
                            {t('competencies.expert.confirmRemove')}
                          </button>
                        ) : (
                          <button type="button" className="btn btn-ghost !min-h-10 !py-2" onClick={() => setConfirm(f.id)}>
                            <Trash2 size={17} aria-hidden />{t('competencies.expert.remove')}
                          </button>
                        )
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Пустая библиотека: папка и подпись. */
export function EmptyFolder({ text }: { text: string }) {
  return (
    <div className="grid place-items-center gap-3 rounded-2xl bg-gradient-to-br from-[#f3f6ff] to-[#f1edff] px-4 py-10 text-center">
      <svg viewBox="0 0 120 90" className="w-32" aria-hidden="true">
        <defs>
          <linearGradient id="folder-back" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#b9aeff" />
            <stop offset="1" stopColor="#7ea6ff" />
          </linearGradient>
          <linearGradient id="folder-front" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#d9e4ff" />
            <stop offset="1" stopColor="#9db9ff" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="80" rx="46" ry="6" fill="#356cff" opacity=".12" />
        <path d="M12 22c0-4 3-7 7-7h24l8 9h50c4 0 7 3 7 7v38c0 4-3 7-7 7H19c-4 0-7-3-7-7Z" fill="url(#folder-back)" />
        <rect x="26" y="26" width="64" height="34" rx="4" fill="#fff" transform="rotate(-4 58 43)" />
        <path d="M12 38c0-3 3-6 6-6h84c3 0 6 3 6 6l-4 33c-.4 3-3 5-6 5H22c-3 0-5.600-2-6-5Z" fill="url(#folder-front)" />
      </svg>
      <p className="text-lg font-bold text-ink/80">{text}</p>
    </div>
  );
}
