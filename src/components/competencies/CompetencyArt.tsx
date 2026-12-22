import { motion, useReducedMotion } from 'motion/react';
import { useId } from 'react';
import { Mountains, Trophy } from '../art';

/** Раскрытая книга в лёгкой изометрии: страницы, обложка и мягкая тень. */
function Book({ className = '' }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 240 150" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6f95ff" />
          <stop offset="1" stopColor="#356cff" />
        </linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dfe8ff" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e8e2ff" />
        </linearGradient>
      </defs>
      <ellipse cx="120" cy="136" rx="104" ry="11" fill="#356cff" opacity=".16" />
      {/* обложка */}
      <path d="M8 62 120 24l112 38v52L120 138 8 114Z" fill={`url(#${id}c)`} />
      {/* страницы */}
      <path d="M16 56 120 20v100L16 108Z" fill={`url(#${id}l)`} />
      <path d="M224 56 120 20v100l104-12Z" fill={`url(#${id}r)`} />
      <path d="M120 20v100" stroke="#b9c8f5" strokeWidth="2" />
      {/* строки текста */}
      <g stroke="#b9aeff" strokeWidth="3" strokeLinecap="round" opacity=".8">
        <path d="m34 62 70-24M34 76l70-24M34 90l52-18" />
      </g>
      <g stroke="#7ea6ff" strokeWidth="3" strokeLinecap="round" opacity=".8">
        <path d="m136 38 70 24M136 52l70 24M154 72l52 18" />
      </g>
      <path d="M150 20c4 12 4 22 0 36l-9-8-9 8c-4-14-4-24 0-36Z" fill="#00b9ad" />
    </svg>
  );
}

/** Нейтральная композиция: вершины, книга и кубок. Подходит любой компетенции, ничего о ней не обещает. */
export function CompetencyArt({ className = '' }: { className?: string }) {
  const reduced = useReducedMotion();
  const float = (delay: number, dy: number) =>
    reduced ? {} : { animate: { y: [0, -dy, 0] }, transition: { duration: 5, delay, repeat: Infinity, ease: 'easeInOut' as const } };
  return (
    <div className={`relative ${className}`} aria-hidden="true">
      <Mountains className="absolute inset-x-0 bottom-0 h-full w-full opacity-95" />
      <motion.div className="absolute bottom-[10%] left-[8%] w-[62%]" {...float(0, 8)}>
        <Book className="w-full drop-shadow-[0_18px_22px_rgba(53,108,255,0.25)]" />
      </motion.div>
      <motion.div className="absolute bottom-[26%] right-[8%] w-[30%]" {...float(1.2, 10)}>
        <Trophy className="w-full drop-shadow-[0_14px_18px_rgba(224,138,18,0.3)]" />
      </motion.div>
    </div>
  );
}
