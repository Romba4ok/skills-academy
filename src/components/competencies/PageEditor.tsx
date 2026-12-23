import { Download, Eye, Pencil, Save, Upload } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FILE_ACCEPT, FILE_KINDS, FILE_LIMITS, TEXT_LIMITS, isFileKind } from '../../../shared/content/competencies';
import type { ApiErrorCode, CompetencyDetail, CompetencyEvent, ExpertPanel, ExpertStudent, L, Lang } from '../../../shared/types';
import { formatDate, useLang } from '../../i18n';
import { api, errorCode } from '../../lib/api';
import { formatPhone } from '../../lib/competency';
import { download, toCsv } from '../../lib/report';
import { CalendarCard, type NewEvent } from './Calendar';
import { CompetencyLayout } from './CompetencyLayout';
import { LinkForm } from './LinkList';
import { RichText } from './RichText';

/** Поле без рамки, которое растёт вместе с текстом: печатаешь прямо на странице. */
function InlineText({ value, onChange, className = '', ...rest }: { value: string; onChange: (v: string) => void; className?: string; maxLength?: number; lang?: string; 'aria-label': string; placeholder?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`block w-full resize-none overflow-hidden rounded-xl border-0 bg-transparent p-2 -m-2 outline-none ring-1 ring-transparent transition-shadow hover:ring-[#b9c8f5] focus:bg-white/60 focus:ring-2 focus:ring-brand ${className}`}
      {...rest}
    />
  );
}

/** Редактор страницы: та же раскладка, что у студента, а правимые места заменены полями. */
export function PageEditor({ panel, onChange, controls, expertsAction, nameEditable = false, onCreate }: { panel: ExpertPanel; onChange: (p: ExpertPanel) => void; /** Переключатели в баннере: набор, направление, архив (только у администратора). */ controls?: ReactNode; /** Кнопка «Выбрать эксперта» под списком экспертов (только у администратора). */ expertsAction?: ReactNode; /** Название правится в баннере (только администратором). */ nameEditable?: boolean; /** Новая компетенция: страница ещё не создана, «Создать» сохраняет её. */ onCreate?: (data: { name: L; short: L; intro: L }) => Promise<void>; /** У администратора своего контакта нет: поле только у закреплённых экспертов. */ withContact?: boolean }) {
  const { t } = useTranslation();
  const [editLang, setEditLang] = useState<Lang>('ru');
  const [preview, setPreview] = useState(false);
  const [short, setShort] = useState(panel.competency.short);
  const [intro, setIntro] = useState(panel.competency.intro);
  const [name, setName] = useState(panel.competency.name);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const id = panel.competency.id;

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      if (onCreate) {
        await onCreate({ name, short, intro });
        return;
      }
      let competency = await api.expertSave(id, { short, intro });
      if (nameEditable) competency = { ...competency, name: (await api.adminUpdateCompetency(id, { name })).name };
      onChange({ ...panel, competency });
      setSaved(true);
    } catch (e) {
      setError(errorCode(e));
    }
    setBusy(false);
  }

  // календарь и ссылки сохраняются сразу, без кнопки «Сохранить»
  async function addEvent(event: NewEvent): Promise<ApiErrorCode | null> {
    if (onCreate) return null;
    try {
      const added = await api.expertAddEvent(id, event);
      // регулярные занятия выше разовых дат, даты по порядку
      const key = (e: CompetencyEvent) => (e.day ?? `0${e.weekdays?.[0] ?? 0}${e.time?.from ?? ''}`);
      onChange({ ...panel, events: [...panel.events, added].sort((a, b) => key(a).localeCompare(key(b))) });
      return null;
    } catch (e) {
      return errorCode(e);
    }
  }

  async function removeEvent(eventId: string) {
    setError(null);
    try {
      await api.expertDeleteEvent(id, eventId);
      onChange({ ...panel, events: panel.events.filter((e) => e.id !== eventId) });
    } catch (e) {
      setError(errorCode(e));
    }
  }

  async function addLink(link: { title: string; url: string; description: string }): Promise<ApiErrorCode | null> {
    try {
      const added = await api.expertAddLink(id, link);
      onChange({ ...panel, links: [...panel.links, added] });
      return null;
    } catch (e) {
      return errorCode(e);
    }
  }

  async function removeLink(linkId: string) {
    setError(null);
    try {
      await api.expertDeleteLink(id, linkId);
      onChange({ ...panel, links: panel.links.filter((l) => l.id !== linkId) });
    } catch (e) {
      setError(errorCode(e));
    }
  }

  async function removeFile(fileId: string) {
    setError(null);
    try {
      await api.expertDeleteFile(id, fileId);
      onChange({ ...panel, files: panel.files.filter((f) => f.id !== fileId) });
    } catch (e) {
      setError(errorCode(e));
    }
  }

  // в данных для раскладки — то, что сейчас набрано, а не сохранённое
  const detail: CompetencyDetail = {
    ...panel.competency,
    name,
    short,
    intro,
    photos: panel.files.filter((f) => f.kind === 'photo'),
    files: panel.files.filter((f) => f.kind !== 'photo'),
    links: panel.links,
    events: panel.events,
  };
  const langs: [Lang, string][] = [['ru', 'langRu'], ['kk', 'langKk']];

  return (
    <CompetencyLayout
      data={detail}
      slots={{
        showContacts: false,
        expertsAction,
        titleField: nameEditable ? (
          <div className="w-full max-w-2xl">
            <InlineText
              aria-label={t('competencies.admin.nameLabel')}
              placeholder={t('competencies.admin.nameLabel')}
              lang={editLang}
              maxLength={TEXT_LIMITS.name}
              value={name[editLang]}
              onChange={(v) => { setName({ ...name, [editLang]: v }); setSaved(false); }}
              className="text-3xl font-extrabold leading-tight placeholder:text-ink/40 sm:text-4xl xl:text-[2.7rem]"
            />
          </div>
        ) : undefined,
        header: (
          <div role="group" aria-label={t('competencies.expert.editLang')} className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-muted">{t('competencies.expert.editLang')}:</span>
            {langs.map(([l, label]) => (
              <button key={l} type="button" aria-pressed={editLang === l} onClick={() => setEditLang(l)} className={`rounded-full px-4 py-1.5 text-sm font-bold transition-colors ${editLang === l ? 'bg-brand-strong text-white shadow-btn' : 'bg-white text-ink shadow-card hover:bg-[#eaf0ff]'}`}>
                {t(`competencies.expert.${label}`)}
              </button>
            ))}
          </div>
        ),
        shortField: (
          <div className="w-full max-w-xl pl-2">
            <InlineText
              aria-label={t('competencies.expert.short')}
              placeholder={t('competencies.expert.short')}
              lang={editLang}
              maxLength={TEXT_LIMITS.short}
              value={short[editLang]}
              onChange={(v) => { setShort({ ...short, [editLang]: v }); setSaved(false); }}
              className="text-lg text-ink/80 placeholder:text-ink/40"
            />
          </div>
        ),
        actions: (
          <>
            {controls}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
              <Save size={18} aria-hidden />{t(onCreate ? 'competencies.admin.create' : 'common.save')}
            </button>
            {saved && <span role="status" className="rounded-full bg-white/90 px-3 py-1.5 font-bold text-teal-ink shadow-card">✓ {t('competencies.expert.saved')}</span>}
            {error && <span role="alert" className="rounded-full bg-[#ffe9e6] px-3 py-1.5 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</span>}
          </div>
          </>
        ),
        introField: (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted">{preview ? t('competencies.expert.preview') : t('competencies.expert.typeHere')}</p>
              <button type="button" className="btn btn-ghost !min-h-9 !px-3 !py-1.5 text-sm" aria-pressed={preview} onClick={() => setPreview(!preview)}>
                {preview ? <Pencil size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
                {t(preview ? 'competencies.expert.backToEdit' : 'competencies.expert.showPreview')}
              </button>
            </div>
            {preview ? (
              intro[editLang].trim() ? <RichText text={intro[editLang]} /> : <p className="text-muted">{t('competencies.introEmpty')}</p>
            ) : (
              // печатать можно прямо здесь, в том же месте, где текст видят студенты
              <InlineText
                aria-label={t('competencies.intro')}
                placeholder={t('competencies.expert.introPlaceholder')}
                lang={editLang}
                maxLength={TEXT_LIMITS.intro}
                value={intro[editLang]}
                onChange={(v) => { setIntro({ ...intro, [editLang]: v }); setSaved(false); }}
                className="min-h-40 text-[1.05rem] leading-relaxed placeholder:text-ink/40"
              />
            )}
            <p className="text-sm text-muted">{intro[editLang].length} / {TEXT_LIMITS.intro}. {t('competencies.expert.formatHint')}</p>
          </div>
        ),
        manage: {
          files: panel.files,
          onRemove: (fid) => void removeFile(fid),
          uploader: onCreate ? <p className="rounded-2xl bg-[#eef3ff] p-4 text-sm text-muted">{t('competencies.admin.afterCreate')}</p> : <UploadForm panel={panel} onChange={onChange} />,
          links: panel.links,
          onRemoveLink: (lid) => void removeLink(lid),
          linkForm: onCreate ? null : <LinkForm onAdd={addLink} />,
        },
        calendar: onCreate ? undefined : <CalendarCard events={panel.events} manage={{ onAdd: addEvent, onRemove: (eid) => void removeEvent(eid) }} />,
      }}
    />
  );
}

function UploadForm({ panel, onChange }: { panel: ExpertPanel; onChange: (p: ExpertPanel) => void }) {
  const { t } = useTranslation();
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<ApiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const id = panel.competency.id;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get('file');
    if (!(file instanceof File) || !file.size) return;
    if (file.size > FILE_LIMITS.bytes) return setError('file_too_large');
    setBusy(true);
    setError(null);
    try {
      const kind = data.get('kind');
      const added = await api.expertUpload(id, file, { year: String(data.get('year') ?? ''), kind: isFileKind(kind) ? kind : 'other', description: String(data.get('description') ?? '') });
      onChange({ ...panel, files: [added, ...panel.files].sort((a, b) => (b.year ?? 0) - (a.year ?? 0)) });
      form.current?.reset();
    } catch (e) {
      setError(errorCode(e));
    }
    setBusy(false);
  }

  return (
    <form ref={form} onSubmit={(e) => void submit(e)} className="min-w-0 space-y-3 overflow-hidden rounded-2xl bg-[#eef3ff] p-4 [&_.field]:w-full [&_.field]:min-w-0">
      <h3 className="text-lg font-extrabold">{t('competencies.expert.addFile')}</h3>
      <label className="block">
        <span className="mb-1 block font-semibold">{t('competencies.expert.file')}</span>
        <input className="field" name="file" type="file" accept={FILE_ACCEPT} required />
      </label>
      <div className="grid gap-3">
        <label className="block">
          <span className="mb-1 block font-semibold">{t('competencies.expert.kind')}</span>
          <select className="field" name="kind" defaultValue="materials">
            {FILE_KINDS.map((k) => <option key={k} value={k}>{t(`competencies.kinds.${k}`)}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-semibold">{t('competencies.expert.year')}</span>
          <input className="field" name="year" type="number" inputMode="numeric" min={2000} max={2100} placeholder="2025" />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block font-semibold">{t('competencies.expert.description')}</span>
        <input className="field" name="description" maxLength={TEXT_LIMITS.description} />
      </label>
      <p className="text-sm text-muted">{t('competencies.expert.limits', { mb: FILE_LIMITS.bytes / 1024 / 1024, count: FILE_LIMITS.perCompetency })}</p>
      {error && <p role="alert" className="rounded-xl bg-[#ffe9e6] p-3 font-semibold text-[#a3261b]">{t(`errors.${error}`)}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy}>
        <Upload size={18} aria-hidden />{t(busy ? 'competencies.expert.uploading' : 'competencies.expert.upload')}
      </button>
    </form>
  );
}

export function StudentsTable({ panel }: { panel: ExpertPanel }) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const exam = (s: ExpertStudent) =>
    s.best === null ? t('competencies.expert.examNone') : t(s.passed ? 'competencies.expert.examPassed' : 'competencies.expert.examFailed', { percent: s.best });
  const yesNo = (v: boolean) => t(v ? 'competencies.expert.yes' : 'competencies.expert.no');

  function exportCsv() {
    download(
      'skills-academy-students.csv',
      toCsv([
        ['ФИО', 'Логин', 'Телефон', 'Записан', 'Уроки', 'Экзамен', 'Сертификат'],
        ...panel.students.map((s) => [s.fullName, s.login, s.phone, formatDate(s.joinedAt, 'ru'), `${s.lessonsDone}/${s.lessonsTotal}`, s.best === null ? '' : `${s.best}%`, s.certified ? 'да' : 'нет']),
      ]),
    );
  }

  return (
    <div className="card space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-extrabold">{t('competencies.expert.count', { count: panel.students.length })}</h3>
        <button type="button" className="btn btn-ghost !min-h-10 !py-2" disabled={!panel.students.length} onClick={exportCsv}>
          <Download size={17} aria-hidden />{t('competencies.expert.export')}
        </button>
      </div>
      {panel.students.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className="text-sm text-muted">
                {(['student', 'phone', 'joined', 'lessons', 'exam', 'certificate'] as const).map((k) => <th key={k} className="px-3 py-2 font-semibold">{t(`competencies.expert.${k}`)}</th>)}
              </tr>
            </thead>
            <tbody>
              {panel.students.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="px-3 py-3"><p className="font-bold">{s.fullName}</p><p className="text-sm text-muted">{s.login}</p></td>
                  <td className="whitespace-nowrap px-3 py-3"><a href={`tel:${s.phone}`} className="font-semibold text-brand-strong">{formatPhone(s.phone)}</a></td>
                  <td className="whitespace-nowrap px-3 py-3">{formatDate(s.joinedAt, lang)}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-semibold">{s.lessonsDone} / {s.lessonsTotal}</td>
                  <td className="px-3 py-3">{exam(s)}</td>
                  <td className="px-3 py-3">{yesNo(s.certified)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="text-muted">{t('competencies.expert.studentsEmpty')}</p>}
      <p className="text-sm text-muted">{t('competencies.expert.privacy')}</p>
    </div>
  );
}
