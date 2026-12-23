import { Check, Lock, MessageCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { sectorName } from '../../../shared/content/competencies';
import type { CompetencyDetail, CompetencyExpert, CompetencyFile, CompetencyLink } from '../../../shared/types';
import { CalendarCard } from './Calendar';
import { LinkList } from './LinkList';
import { useLang } from '../../i18n';
import { contactLink, formatPhone, pickText } from '../../lib/competency';
import { Reveal } from '../ui';
import { CompetencyArt } from './CompetencyArt';
import { EmptyFolder, FileList } from './FileList';
import { Gallery } from './Gallery';
import { RichText } from './RichText';

const AVATARS = ['from-[#8fb0ff] to-[#356cff]', 'from-[#7fe3da] to-[#009e94]', 'from-[#d3ccff] to-[#7c6cf0]', 'from-[#ffdcae] to-[#f08a2e]'];

const initials = (fullName: string) =>
  fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

/** Эксперт: аватар с инициалами, ФИО, контакт и кнопка «Связаться» (почта, Telegram, звонок; иначе контакт копируется). */
function ExpertCard({ expert, index, showContact }: { expert: CompetencyExpert; index: number; showContact: boolean }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const link = expert.contact ? contactLink(expert.contact) : null;
  return (
    <li className="rounded-2xl bg-gradient-to-br from-[#f3f6ff] to-[#f4f0ff] p-4">
      <div className="flex items-center gap-3.5">
        <span aria-hidden className={`grid size-14 shrink-0 place-items-center rounded-full bg-gradient-to-br text-xl font-extrabold text-white shadow-btn ${AVATARS[index % AVATARS.length]}`}>
          {initials(expert.fullName)}
        </span>
        <div className="min-w-0">
          <p className="break-words text-lg font-extrabold leading-snug">{expert.fullName}</p>
          {showContact && expert.contact && <p className="select-all break-words text-sm"><span className="text-muted">{t('competencies.contact')}: </span>{formatPhone(expert.contact)}</p>}
          {showContact && !expert.contact && <p className="text-sm text-muted">{t('competencies.noContact')}</p>}
        </div>
      </div>
      {showContact && expert.contact && (link ? (
        <a href={link.href} {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="btn btn-primary mt-3 w-full !min-h-10 !py-2">
          <MessageCircle size={17} aria-hidden />{t('competencies.reach')}
        </a>
      ) : (
        <button type="button" className="btn btn-primary mt-3 w-full !min-h-10 !py-2" onClick={() => void navigator.clipboard?.writeText(expert.contact!).then(() => setCopied(true), () => undefined)}>
          {copied ? <Check size={17} aria-hidden /> : <MessageCircle size={17} aria-hidden />}{t(copied ? 'competencies.copied' : 'competencies.reach')}
        </button>
      ))}
    </li>
  );
}

export interface LayoutSlots {
  /** Над заголовком баннера (ссылка «назад»). */
  header?: ReactNode;
  /** Под описанием в баннере: статус и кнопки. */
  actions?: ReactNode;
  /** Вместо краткого описания в баннере: поле ввода эксперта. */
  shortField?: ReactNode;
  /** Вместо текста «О компетенции»: редактор эксперта. */
  introField?: ReactNode;
  /** Режим эксперта: все материалы (с фото) с кнопками удаления и форма загрузки. */
  manage?: { files: CompetencyFile[]; onRemove: (id: string) => void; uploader: ReactNode; links: CompetencyLink[]; onRemoveLink: (id: string) => void; linkForm: ReactNode };
  /** Календарь с формой добавления (у эксперта и администратора). */
  calendar?: ReactNode;
  /** Название страницы: у администратора правится прямо в баннере. */
  titleField?: ReactNode;
  /** Кнопка под списком экспертов (у администратора — «Выбрать эксперта»). */
  expertsAction?: ReactNode;
  /** Показывать контакты экспертов (у студента — после записи). */
  showContacts?: boolean;
  /** Гость: вместо экспертов подсказка о входе. */
  guest?: boolean;
}

/**
 * Страница компетенции: баннер, описание и фото слева, эксперты и материалы справа.
 * Её видят студенты, и в таком же виде её настраивает эксперт: слоты подменяют только то, что он правит.
 */
export function CompetencyLayout({ data, slots = {} }: { data: CompetencyDetail; slots?: LayoutSlots }) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const intro = pickText(data.intro, lang);
  const unlocked = data.files !== null;
  const showContacts = slots.showContacts ?? unlocked;
  // материалы — это файлы и ссылки вместе
  const count = slots.manage ? slots.manage.files.length + slots.manage.links.length : (data.files?.length ?? 0) + (data.links?.length ?? 0);
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Reveal>
        <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#eef2ff] via-[#dceaff] to-[#e6defc] shadow-card">
          <div className="grid grid-cols-[minmax(0,1fr)] items-center lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div className="relative z-10 flex flex-col items-start gap-4 p-6 sm:p-9 lg:py-12">
              {slots.header}
              <p className="text-sm font-bold uppercase tracking-wide text-teal-ink">{sectorName(data.sector)[lang]}</p>
              {slots.titleField ?? <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl xl:text-[2.7rem]">{pickText(data.name, lang)}</h1>}
              {slots.shortField ?? <p className="max-w-xl text-lg text-ink/80">{pickText(data.short, lang)}</p>}
              {slots.actions}
            </div>
            <CompetencyArt className="order-first h-56 sm:h-64 lg:order-none lg:h-full lg:min-h-[340px]" />
          </div>
        </section>
      </Reveal>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]">
        <Reveal delay={0.05} className="space-y-6">
          <section className="card rounded-3xl p-6 sm:p-8" aria-labelledby="about-title">
            <h2 id="about-title" className="mb-4 text-2xl font-extrabold">{t('competencies.intro')}</h2>
            {slots.introField ?? (intro ? <RichText text={intro} /> : <p className="text-muted">{t('competencies.introEmpty')}</p>)}
          </section>
          {data.photos.length > 0 && (
            <section className="card rounded-3xl p-6 sm:p-8" aria-labelledby="gallery-title">
              <h2 id="gallery-title" className="mb-4 text-2xl font-extrabold">{t('competencies.gallery')}</h2>
              <Gallery competencyId={data.id} photos={data.photos} />
            </section>
          )}
        </Reveal>

        {/* эксперт и материалы остаются на экране при прокрутке; если колонка выше окна, она прокручивается внутри */}
        <Reveal delay={0.1} className="-m-1 space-y-6 p-1 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:overscroll-contain">
          <section className="card rounded-3xl p-6" aria-labelledby="experts-title">
            <h2 id="experts-title" className="mb-4 text-2xl font-extrabold">{t('competencies.experts')}</h2>
            {slots.guest ? (
              <p className="flex items-center gap-3 rounded-2xl bg-[#eef1f8] p-4 text-muted"><Lock size={20} className="shrink-0" aria-hidden />{t('competencies.guestExperts')}</p>
            ) : data.experts.length ? (
              <ul className="space-y-3">
                {data.experts.map((e, i) => <ExpertCard key={e.id} expert={e} index={i} showContact={showContacts} />)}
              </ul>
            ) : <p className="text-muted">{t('competencies.noExperts')}</p>}
            {!unlocked && data.experts.length > 0 && <p className="mt-3 text-sm text-muted">{t('competencies.contactLocked')}</p>}
            {slots.expertsAction && <div className="mt-4">{slots.expertsAction}</div>}
          </section>

          {slots.calendar ?? <CalendarCard events={data.events} />}

          <section className="card rounded-3xl p-6" aria-labelledby="materials-title">
            <h2 id="materials-title" className="mb-4 text-2xl font-extrabold">
              {t('competencies.materials')}
              {count ? <span className="ml-2 text-lg font-bold text-muted">{count}</span> : null}
            </h2>
            {slots.manage ? (
              <div className="space-y-5">
                {slots.manage.uploader}
                {slots.manage.linkForm}
                {count ? (
                  <>
                    <LinkList links={slots.manage.links} onRemove={slots.manage.onRemoveLink} />
                    <FileList compact competencyId={data.id} files={slots.manage.files} onRemove={slots.manage.onRemove} />
                  </>
                ) : (
                  <EmptyFolder text={t('competencies.materialsEmpty')} />
                )}
              </div>
            ) : data.files === null ? (
              <p className="flex items-center gap-3 rounded-2xl bg-[#eef1f8] p-4 text-muted"><Lock size={20} aria-hidden />{t('competencies.materialsLocked')}</p>
            ) : count ? (
              <div className="space-y-7">
                <LinkList links={data.links ?? []} />
                <FileList compact competencyId={data.id} files={data.files} />
              </div>
            ) : (
              <EmptyFolder text={t('competencies.materialsEmpty')} />
            )}
          </section>
        </Reveal>
      </div>
    </div>
  );
}
