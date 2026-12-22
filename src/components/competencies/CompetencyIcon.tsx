import { useId, type ReactNode } from 'react';

/**
 * Объёмные иконки компетенций в одном стиле: мягкий объём, скруглённые формы, пастельные цвета.
 * Иконка подбирается по категории (направлению) компетенции, а не по названию: новые компетенции получают её сами.
 * Если категория неизвестна, показывается общая фирменная иллюстрация.
 */
type Paint = (key: 'b' | 'l' | 't' | 'p' | 'w' | 'g' | 'd') => string;

function Grad({ id }: { id: string }) {
  const stops: [string, string, string][] = [
    ['b', '#9bb9ff', '#356cff'],
    ['l', '#e2dcff', '#a99cf5'],
    ['t', '#a6efe8', '#13b3a6'],
    ['p', '#ffe3bf', '#f5a14a'],
    ['w', '#ffffff', '#dfe8ff'],
    ['g', '#fff0b8', '#f2b230'],
    ['d', '#5f86ff', '#2458e8'],
  ];
  return (
    <defs>
      {stops.map(([k, a, b]) => (
        <linearGradient key={k} id={`${id}${k}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      ))}
    </defs>
  );
}

function Frame({ children }: { children: (f: Paint) => ReactNode }) {
  const id = useId();
  const f: Paint = (k) => `url(#${id}${k})`;
  return (
    <svg viewBox="0 0 96 96" className="size-full" aria-hidden="true">
      <Grad id={id} />
      <ellipse cx="48" cy="87" rx="29" ry="4.500" fill="#356cff" opacity=".13" />
      {children(f)}
    </svg>
  );
}

/** Куб в лёгкой изометрии: верх светлее, правая грань темнее. */
function Cube({ x, y, s, top, left, right }: { x: number; y: number; s: number; top: string; left: string; right: string }) {
  const h = s / 2;
  return (
    <g strokeLinejoin="round">
      <path d={`M${x} ${y - h}l${s} ${h / 1.2}l-${s} ${h / 1.2}l-${s} -${h / 1.2}Z`} fill={top} />
      <path d={`M${x - s} ${y - h + h / 1.2}l${s} ${h / 1.2}v${s}l-${s} -${h / 1.2}Z`} fill={left} />
      <path d={`M${x + s} ${y - h + h / 1.2}l-${s} ${h / 1.2}v${s}l${s} -${h / 1.2}Z`} fill={right} />
    </g>
  );
}

const Laptop = () => (
  <Frame>{(f) => (
    <>
      <rect x="17" y="18" width="62" height="44" rx="7" fill={f('d')} />
      <rect x="22" y="23" width="52" height="34" rx="3.500" fill="#fff" />
      <rect x="28" y="42" width="7" height="11" rx="2" fill={f('t')} />
      <rect x="39" y="35" width="7" height="18" rx="2" fill={f('l')} />
      <rect x="50" y="39" width="7" height="14" rx="2" fill={f('p')} />
      <path d="m27 36 12-7 11 5 17-9" fill="none" stroke={f('b')} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9 64h78c0 6-4 9-9 9H18c-5 0-9-3-9-9Z" fill={f('l')} />
      <rect x="38" y="64" width="20" height="3.500" rx="1.700" fill="#fff" opacity=".7" />
    </>
  )}</Frame>
);

const Design = () => (
  <Frame>{(f) => (
    <>
      <path d="M44 22c-17 0-30 11-30 26 0 14 11 24 26 24 6 0 8-4 6-8-2-5 1-9 7-9h10c7 0 11-5 11-11C74 32 62 22 44 22Z" fill={f('p')} />
      <path d="M26 38c5-8 13-11 21-11" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".6" />
      <circle cx="30" cy="46" r="5.500" fill={f('b')} />
      <circle cx="43" cy="36" r="5.500" fill={f('t')} />
      <circle cx="57" cy="40" r="5.500" fill={f('l')} />
      <circle cx="31" cy="60" r="5.500" fill="#fff" />
      <g transform="rotate(38 68 34)">
        <rect x="64" y="8" width="8" height="38" rx="4" fill={f('d')} />
        <rect x="64" y="42" width="8" height="9" fill={f('w')} />
        <path d="M64 51h8c0 8-2 14-4 18-2-4-4-10-4-18Z" fill={f('g')} />
      </g>
    </>
  )}</Frame>
);

const Bell = () => (
  <Frame>{(f) => (
    <>
      <rect x="45" y="17" width="6" height="9" rx="2" fill={f('l')} />
      <circle cx="48" cy="15" r="5" fill={f('d')} />
      <path d="M17 66c0-20 14-34 31-34s31 14 31 34Z" fill={f('g')} />
      <path d="M26 58c1-12 8-20 17-23" fill="none" stroke="#fff" strokeWidth="4.500" strokeLinecap="round" opacity=".7" />
      <rect x="10" y="66" width="76" height="10" rx="5" fill={f('l')} />
      <rect x="18" y="68" width="30" height="3" rx="1.500" fill="#fff" opacity=".6" />
    </>
  )}</Frame>
);

const Gear = ({ cx, cy, r, fill }: { cx: number; cy: number; r: number; fill: string }) => (
  <g>
    {[0, 45, 90, 135].map((a) => (
      <rect key={a} x={cx - r * 0.28} y={cy - r * 1.18} width={r * 0.56} height={r * 2.36} rx={r * 0.18} fill={fill} transform={`rotate(${a} ${cx} ${cy})`} />
    ))}
    <circle cx={cx} cy={cy} r={r} fill={fill} />
    <circle cx={cx} cy={cy} r={r * 0.42} fill="#fff" />
  </g>
);


const Construction = () => (
  <Frame>{(f) => (
    <>
      <path d="M17 60c0-19 13-32 31-32s31 13 31 32Z" fill={f('g')} />
      <rect x="43" y="24" width="10" height="36" rx="5" fill={f('p')} />
      <path d="M26 54c1-11 8-19 17-22" fill="none" stroke="#fff" strokeWidth="4.500" strokeLinecap="round" opacity=".7" />
      <rect x="10" y="60" width="76" height="11" rx="5.500" fill={f('d')} />
      <rect x="18" y="62.500" width="28" height="3" rx="1.500" fill="#fff" opacity=".5" />
    </>
  )}</Frame>
);

const Industry = () => (
  <Frame>{(f) => (
    <>
      <Gear cx={38} cy={52} r={21} fill={f('d')} />
      <Gear cx={68} cy={28} r={13} fill={f('t')} />
      <path d="M24 40c4-6 9-9 15-10" fill="none" stroke="#fff" strokeWidth="3.500" strokeLinecap="round" opacity=".45" />
    </>
  )}</Frame>
);

const Transport = () => (
  <Frame>{(f) => (
    <>
      <path d="M11 64c0-5 3-8 8-9l7-15c2-4 5-6 10-6h24c5 0 8 2 10 6l7 15c5 1 8 4 8 9v7H11Z" fill={f('b')} />
      <path d="M31 41l-4.500 11h43L65 41c-1-2-2-3-4-3H35c-2 0-3 1-4 3Z" fill="#fff" opacity=".92" />
      <rect x="45" y="38" width="3" height="14" fill={f('b')} />
      <circle cx="28" cy="71" r="10" fill={f('d')} />
      <circle cx="28" cy="71" r="4.500" fill="#fff" />
      <circle cx="68" cy="71" r="10" fill={f('d')} />
      <circle cx="68" cy="71" r="4.500" fill="#fff" />
      <circle cx="80" cy="61" r="3.200" fill={f('g')} />
    </>
  )}</Frame>
);

const Education = () => (
  <Frame>{(f) => (
    <>
      <path d="M26 44v14c0 6 10 11 22 11s22-5 22-11V44L48 54Z" fill={f('b')} />
      <path d="M48 17 86 33 48 49 10 33Z" fill={f('d')} />
      <path d="M26 31 48 22" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".5" />
      <path d="M80 36v20" stroke={f('g')} strokeWidth="3" strokeLinecap="round" />
      <circle cx="80" cy="59" r="4" fill={f('g')} />
    </>
  )}</Frame>
);

const Economy = () => (
  <Frame>{(f) => (
    <>
      <rect x="12" y="52" width="15" height="26" rx="4" fill={f('t')} />
      <rect x="32" y="40" width="15" height="38" rx="4" fill={f('l')} />
      <rect x="52" y="28" width="15" height="50" rx="4" fill={f('b')} />
      <circle cx="73" cy="26" r="15" fill={f('g')} />
      <circle cx="73" cy="26" r="9.500" fill="none" stroke="#fff" strokeWidth="3" opacity=".85" />
      <path d="M67 17c3-3 7-4 11-3" fill="none" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" opacity=".7" />
    </>
  )}</Frame>
);

const Agro = () => (
  <Frame>{(f) => (
    <>
      <path d="M48 60V36" stroke={f('t')} strokeWidth="4.500" strokeLinecap="round" />
      <path d="M48 46C35 47 25 39 25 27c12-1 23 6 23 19Z" fill={f('t')} />
      <path d="M48 38c0-14 9-23 23-23 0 14-9 23-23 23Z" fill={f('l')} />
      <path d="M26 60h44l-5 21H31Z" fill={f('p')} />
      <rect x="22" y="56" width="52" height="9" rx="4.500" fill={f('g')} />
    </>
  )}</Frame>
);

const Generic = () => (
  <Frame>{(f) => (
    <>
      <Cube x={48} y={56} s={24} top={f('l')} left="#b7aaf5" right="#8e7fe6" />
      <path d="m48 12 4.500 9.500 10.500 1.200-7.800 7.200 2.200 10.300L48 34.800l-9.400 5.400 2.200-10.300-7.800-7.200 10.500-1.200Z" fill={f('g')} />
    </>
  )}</Frame>
);

const TILES = [
  'from-[#e8efff] to-[#d9e5ff]',
  'from-[#ece7ff] to-[#ddd5ff]',
  'from-[#e1f7f4] to-[#c9f0ec]',
  'from-[#fff1de] to-[#ffe5c7]',
];

/** Значок по категории (направлению). Новые категории получают общую иллюстрацию и ничего не требуют в коде. */
const BY_CATEGORY: Record<string, ReactNode> = {
  construction: <Construction />,
  ict: <Laptop />,
  industry: <Industry />,
  art: <Design />,
  social: <Bell />,
  transport: <Transport />,
  education: <Education />,
  economy: <Economy />,
  agro: <Agro />,
};

const tileOf = (category: string) => {
  let h = 0;
  for (const ch of category) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TILES[h % TILES.length]!;
};

/** Картинка карточки: фото компетенции, если оно есть, иначе значок категории на пастельной плитке. */
export function CompetencyIcon({ category, imageUrl, className = '' }: { category: string; imageUrl?: string | null; className?: string }) {
  if (imageUrl) {
    return <img src={imageUrl} alt="" loading="lazy" className={`rounded-2xl bg-[#eef3ff] object-cover ${className}`} />;
  }
  return (
    <div className={`grid place-items-center rounded-2xl bg-gradient-to-br p-2.5 ${tileOf(category)} ${className}`}>
      {BY_CATEGORY[category] ?? <Generic />}
    </div>
  );
}
