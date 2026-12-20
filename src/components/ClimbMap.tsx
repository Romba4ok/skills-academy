import { motion } from 'motion/react';
import { Check, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLang } from '../i18n';
import type { Status } from '../lib/progress';
import { Mountains, Trophy } from './art';

export interface MapNode {
  id: string;
  label: string;
  status: Status;
}

function Marker({ node, index }: { node: MapNode; index: number }) {
  const style = {
    done: 'bg-teal text-white',
    current: 'bg-brand-strong text-white ring-8 ring-brand/25',
    locked: 'bg-[#cfd7e8] text-[#55627d]',
  }[node.status];
  return (
    <span className={`relative grid size-14 shrink-0 place-items-center rounded-full border-4 border-white text-xl font-extrabold shadow-card ${style}`}>
      {/* подсветка активного этапа: три мягкие волны, без бесконечного движения */}
      {node.status === 'current' && (
        <motion.span
          className="absolute -inset-1 rounded-full border-4 border-brand"
          initial={{ opacity: 0.7, scale: 1 }}
          animate={{ opacity: 0, scale: 1.7 }}
          transition={{ duration: 1.6, repeat: 2, ease: 'easeOut' }}
        />
      )}
      {node.status === 'done' ? <Check size={26} strokeWidth={3.5} aria-hidden /> : node.status === 'locked' ? <Lock size={20} aria-hidden /> : index + 1}
    </span>
  );
}

export function ClimbMap({ nodes, selected, onSelect }: { nodes: MapNode[]; selected: string; onSelect: (id: string) => void }) {
  const { t } = useTranslation();
  const { lang } = useLang();
  const last = nodes.length - 1;
  const points = nodes.map((_, i) => ({
    x: 10 + (i * 78) / last,
    y: 72 - (i * 40) / last + (i % 2 && i !== last ? -3 : 0),
  }));
  const path = points.reduce((d, p, i) => {
    if (!i) return `M0 ${p.y + 10} Q ${p.x / 2} ${p.y + 8} ${p.x} ${p.y}`;
    const prev = points[i - 1]!;
    const mid = (prev.x + p.x) / 2;
    return `${d} C ${mid} ${prev.y}, ${mid} ${p.y}, ${p.x} ${p.y}`;
  }, '');
  const statusText = { done: t('course.done'), current: t('course.current'), locked: t('course.locked') };
  const aria = (n: MapNode) => `${n.label}: ${statusText[n.status]}`;

  return (
    <section aria-label={t('course.map')} lang={lang} className="card relative overflow-hidden bg-gradient-to-b from-[#dce9ff] to-[#f1fbfa]">
      <Mountains className="pointer-events-none absolute inset-0 size-full" />

      {/* широкий экран: путь к вершине по диагонали */}
      <div className="relative hidden h-[440px] xl:block">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">
          <motion.path
            d={`${path} Q 94 ${points[last]!.y - 4} 90 22`}
            fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: 'easeInOut' }}
          />
        </svg>
        <Trophy className="absolute right-[4%] top-[4%] h-24 w-[90px] drop-shadow-lg" />
        <ol>
          {nodes.map((node, i) => (
            <li key={node.id} className="absolute -translate-x-1/2" style={{ left: `${points[i]!.x}%`, top: `calc(${points[i]!.y}% - 28px)` }}>
              <motion.button
                type="button"
                onClick={() => onSelect(node.id)}
                aria-label={aria(node)}
                aria-pressed={selected === node.id}
                className="group flex w-[104px] flex-col items-center gap-2 rounded-2xl"
                initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.15 * i, type: 'spring', stiffness: 220 }}
                whileHover={{ scale: 1.07 }}
              >
                <Marker node={node} index={i} />
                <span className={`rounded-xl px-2 py-1.5 text-center text-xs font-bold leading-tight shadow-card [hyphens:auto] ${selected === node.id ? 'bg-ink text-white' : 'bg-white/95'}`}>
                  {node.label}
                </span>
              </motion.button>
            </li>
          ))}
        </ol>
      </div>

      {/* телефон и планшет: вертикальный маршрут снизу вверх */}
      <div className="relative p-4 xl:hidden">
        <Trophy className="mx-auto mb-2 h-20 w-[74px]" />
        <ol className="flex flex-col-reverse gap-3">
          {nodes.map((node, i) => (
            <li key={node.id} className="relative">
              {i < last && <span className="absolute -top-3 left-[35px] h-3 w-1.5 rounded bg-white" aria-hidden="true" />}
              <button
                type="button"
                onClick={() => onSelect(node.id)}
                aria-label={aria(node)}
                aria-pressed={selected === node.id}
                className={`flex w-full items-center gap-4 rounded-2xl p-2 text-left ${selected === node.id ? 'bg-white shadow-card ring-2 ring-brand/40' : 'bg-white/90'}`}
              >
                <Marker node={node} index={i} />
                <span className="font-bold">{node.label}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
