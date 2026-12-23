import { ArrowLeft, RotateCcw, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { sectorName } from '../../../shared/content/competencies';
import { QUIZ, rankCompetencies } from '../../../shared/content/quiz';
import type { Competency } from '../../../shared/types';
import { useLang } from '../../i18n';
import { pickText } from '../../lib/competency';
import { Modal } from '../ui';
import { CompetencyIcon } from './CompetencyIcon';

const TOP = 3;

/**
 * «Узнай своё направление»: несколько вопросов, затем подходящие компетенции из текущего списка.
 * Подбор считается по направлениям и словам в названии и описании, поэтому новые компетенции попадают в него сами.
 */
export function DirectionQuiz({
  open,
  onClose,
  list,
  canChoose,
  onChoose,
}: {
  open: boolean;
  onClose: () => void;
  /** Компетенции, из которых подбираем: только открытые для записи. */
  list: Competency[];
  canChoose: boolean;
  onChoose: (item: Competency) => void;
}) {
  const { t } = useTranslation();
  return (
    <Modal wide open={open} onClose={onClose} label={t('competencies.quiz.title')}>
      {open && <Quiz list={list} canChoose={canChoose} onClose={onClose} onChoose={onChoose} />}
    </Modal>
  );
}

function Quiz({ list, canChoose, onClose, onChoose }: { list: Competency[]; canChoose: boolean; onClose: () => void; onChoose: (item: Competency) => void }) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const step = answers.length;
  const done = step >= QUIZ.length;
  const question = QUIZ[step];

  const results = done ? rankCompetencies(list, answers).slice(0, TOP) : [];

  return (
    <div className="max-h-[85vh] space-y-5 overflow-y-auto p-1">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-teal-ink"><Sparkles size={16} aria-hidden />{t('competencies.quiz.title')}</p>
          {!done && <p className="mt-1 text-sm text-muted">{t('competencies.quiz.step', { n: step + 1, total: QUIZ.length })}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label={t('nav.close')} className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#eaf0ff]"><X aria-hidden /></button>
      </div>

      {!done && (
        <div className="h-2 overflow-hidden rounded-full bg-[#e6ecfb]" aria-hidden>
          <motion.div className="h-full rounded-full bg-brand" animate={{ width: `${(step / QUIZ.length) * 100}%` }} transition={{ duration: 0.3 }} />
        </div>
      )}

      <AnimatePresence mode="wait">
        {question && !done ? (
          <motion.fieldset key={question.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }} className="space-y-3">
            <legend className="mb-3 text-2xl font-extrabold leading-snug">{question.text[lang]}</legend>
            {question.options.map((o, i) => (
              <button
                key={i}
                type="button"
                data-quiz-option
                onClick={() => setAnswers([...answers, i])}
                className="block w-full rounded-2xl border-[1.5px] border-line bg-white px-5 py-4 text-left font-semibold transition-colors hover:border-brand hover:bg-[#eef3ff] [overflow-wrap:anywhere]"
              >
                {o.text[lang]}
              </button>
            ))}
            <div className="flex flex-wrap justify-between gap-3 pt-1">
              <button type="button" className="btn btn-ghost !min-h-10 !py-2" disabled={!step} onClick={() => setAnswers(answers.slice(0, -1))}>
                <ArrowLeft size={17} aria-hidden />{t('common.back')}
              </button>
              <button type="button" className="text-sm font-semibold text-muted underline-offset-4 hover:underline" onClick={() => setAnswers([...answers, null])}>
                {t('competencies.quiz.skip')}
              </button>
            </div>
          </motion.fieldset>
        ) : (
          <motion.section key="result" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-4" aria-live="polite">
            <h2 className="text-2xl font-extrabold">{t(results.length ? 'competencies.quiz.resultTitle' : 'competencies.quiz.noResult')}</h2>
            {results.length > 0 && <p className="text-muted">{t('competencies.quiz.resultLead')}</p>}
            <ol className="space-y-3">
              {results.map(({ item }, i) => (
                <li key={item.id} data-quiz-result className={`flex flex-wrap items-center gap-4 rounded-2xl p-4 ${i === 0 ? 'bg-gradient-to-br from-[#eef3ff] to-[#e6faf7] ring-2 ring-brand/30' : 'bg-[#f6f8ff]'}`}>
                  <CompetencyIcon category={item.sector} className="size-16 shrink-0" />
                  <div className="min-w-0 flex-1 basis-56">
                    {i === 0 && <p className="text-xs font-extrabold uppercase tracking-wide text-teal-ink">{t('competencies.quiz.best')}</p>}
                    <p className="text-lg font-extrabold leading-snug [overflow-wrap:anywhere]">{pickText(item.name, lang)}</p>
                    <p className="text-sm text-muted">{sectorName(item.sector)[lang]}</p>
                    {pickText(item.short, lang) && <p className="mt-1 text-sm [overflow-wrap:anywhere]">{pickText(item.short, lang)}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/competencies/${item.id}`} className="btn btn-ghost !min-h-10 !py-2" onClick={onClose}>{t('competencies.details')}</Link>
                    {canChoose && !item.mine && (
                      <button type="button" className="btn btn-primary !min-h-10 !py-2" onClick={() => { onClose(); onChoose(item); }}>{t('competencies.choose')}</button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            <p className="text-sm text-muted">{t('competencies.quiz.note')}</p>
            <button type="button" className="btn btn-ghost" onClick={() => setAnswers([])}><RotateCcw size={17} aria-hidden />{t('competencies.quiz.again')}</button>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
