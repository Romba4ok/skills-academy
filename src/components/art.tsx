import { useId } from 'react';
import type { AchievementKey } from '../../shared/types';

/** Знак: горные вершины над раскрытой книгой. */
export function LogoMark({ className = '' }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#356cff" />
          <stop offset="1" stopColor="#00b9ad" />
        </linearGradient>
      </defs>
      <path d="M38 8 59 33c-7-2.6-13-2.4-19-1.6Z" fill="#00b9ad" />
      <path d="M5 33 23 9l8 11 7-12 13 24c-7-1.6-14-.4-19 3-7-4.6-17-5.4-27-2Z" fill={`url(#${id})`} />
      <path d="m18 16 5-7 5 7-3-1.6-2 2.6-2-2.6Z" fill="#fff" />
      <path d="M5 38.5c10-3.6 20-2.6 27 2.2 7-4.8 17-5.8 27-2.2" fill="none" stroke={`url(#${id})`} strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

export function Mountains({ className = '', snow = true }: { className?: string; snow?: boolean }) {
  const id = useId();
  return (
    <svg viewBox="0 0 800 400" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b9aeff" stopOpacity=".75" />
          <stop offset="1" stopColor="#dbe6ff" stopOpacity=".5" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7ea6ff" stopOpacity=".7" />
          <stop offset="1" stopColor="#cfe0ff" stopOpacity=".65" />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#57d6cc" stopOpacity=".8" />
          <stop offset="1" stopColor="#d9f6f3" />
        </linearGradient>
      </defs>
      <path d="M0 300 110 180l60 55 130-170 105 125 55-55 110 110 80-90 150 150v95H0Z" fill={`url(#${id}a)`} />
      {snow && (
        <path d="m262 115 38-50 36 43-22-8-14 18-15-16Zm362 75 26-29 30 31-20-7-10 14-9-13Z" fill="#fff" opacity=".92" />
      )}
      <path d="M0 340 130 245l90 60 140-95 130 100 110-85 200 120v55H0Z" fill={`url(#${id}b)`} />
      <path d="M0 345c90-42 170-38 250-6s150 30 230-8 190-48 320 10v59H0Z" fill={`url(#${id}c)`} />
      <g fill="#2fb8ae" opacity=".55">
        {[60, 84, 104, 650, 674, 702].map((x, i) => (
          <path key={x} d={`m${x} ${352 - (i % 3) * 6} 9 22h-18Z`} />
        ))}
      </g>
    </svg>
  );
}

export function Trophy({ className = '' }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 120 130" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe9a3" />
          <stop offset=".45" stopColor="#ffc43d" />
          <stop offset="1" stopColor="#e08a12" />
        </linearGradient>
      </defs>
      <path d="M31 26H14c0 22 9 34 25 36m50-36h17c0 22-9 34-25 36" fill="none" stroke={`url(#${id}g)`} strokeWidth="8" strokeLinecap="round" />
      <path d="M29 16h62v30c0 22-13 36-31 36S29 68 29 46Z" fill={`url(#${id}g)`} />
      <path d="M38 22h9v24c0 10 3 18 8 24-11-5-17-15-17-27Z" fill="#fff" opacity=".45" />
      <path d="m60 29 5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1Z" fill="#fff8d6" />
      <path d="M53 80h14l3 18H50Z" fill={`url(#${id}g)`} />
      <rect x="37" y="97" width="46" height="11" rx="4" fill={`url(#${id}g)`} />
      <rect x="31" y="107" width="58" height="17" rx="6" fill="#00b9ad" />
    </svg>
  );
}

const BADGES: Record<AchievementKey, { from: string; to: string; path: string }> = {
  first_step: { from: '#8fb0ff', to: '#356cff', path: 'M16 44 28 26l6 8 6-11 12 21Z' },
  rules_expert: { from: '#7fe3da', to: '#009e94', path: 'M18 24c6-2 11-1 16 2 5-3 10-4 16-2v20c-6-2-11-1-16 2-5-3-10-4-16-2Z' },
  professional: { from: '#d3ccff', to: '#7c6cf0', path: 'm34 20 5 10 11 1.500-8 8 2 11-10-5.500-10 5.500 2-11-8-8 11-1.500Z' },
  excellent: { from: '#ffdcae', to: '#f08a2e', path: 'M37 18 23 37h9l-3 15 16-21h-9Z' },
  summit: { from: '#ffe28a', to: '#e59a12', path: 'M17 46V26l9 8 8-13 8 13 9-8v20Z' },
};

export function Badge({ kind, unlocked, className = '' }: { kind: AchievementKey; unlocked: boolean; className?: string }) {
  const id = useId();
  const b = BADGES[kind];
  return (
    <svg viewBox="0 0 68 76" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={unlocked ? b.from : '#e4e9f4'} />
          <stop offset="1" stopColor={unlocked ? b.to : '#b7c1d6'} />
        </linearGradient>
      </defs>
      <path d="M34 2 64 13v26c0 18-12 29-30 35C16 68 4 57 4 39V13Z" fill={`url(#${id})`} />
      <path d="M34 9 57 17.500V39c0 13-9 22-23 27.500C20 61 11 52 11 39V17.500Z" fill="#fff" opacity=".28" />
      <path d={b.path} fill="#fff" />
      {!unlocked && (
        <g transform="translate(24 46)">
          <circle cx="10" cy="11" r="13" fill="#fff" />
          <rect x="4" y="9" width="12" height="10" rx="2" fill="#7b88a3" />
          <path d="M6.500 9V6.500a3.500 3.500 0 0 1 7 0V9" fill="none" stroke="#7b88a3" strokeWidth="2" />
        </g>
      )}
    </svg>
  );
}
