import { animate, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Area, AreaChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export const BLUE = '#2a6bff';
export const TEAL = '#0fc2b4';
export const VIOLET = '#a890ff';
export const PEACH = '#ffbd7a';

/** Число, плавно меняющееся вслед за фильтрами. */
export function Count({ value, suffix = '' }: { value: number | null; suffix?: string }) {
  const reduce = useReducedMotion();
  const from = useRef(0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (value === null) return;
    if (reduce) {
      setShown(value);
      from.current = value;
      return;
    }
    const controls = animate(from.current, value, {
      duration: 0.7,
      ease: 'easeOut',
      onUpdate: (v) => {
        from.current = v;
        setShown(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [value, reduce]);
  return <span data-value={value ?? ''}>{value === null ? '—' : `${shown}${suffix}`}</span>;
}

export interface Line {
  key: string;
  name: string;
  color: string;
}

export function Trend({ data, lines }: { data: object[]; lines: Line[] }) {
  const reduce = useReducedMotion();
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 10, right: 14, bottom: 0, left: -18 }}>
        <defs>
          {lines.map((l) => (
            <linearGradient key={l.key} id={`fill-${l.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={l.color} stopOpacity={0.32} />
              <stop offset="100%" stopColor={l.color} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke="#e4eaf7" vertical={false} />
        <XAxis dataKey="label" tickLine={false} tick={{ fontSize: 12 }} minTickGap={16} padding={{ left: 14, right: 6 }} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
        <Tooltip />
        <Legend iconType="circle" itemSorter={null} wrapperStyle={{ fontSize: 13 }} />
        {lines.map((l) => (
          <Area key={l.key} dataKey={l.key} name={l.name} type="linear" stroke={l.color} strokeWidth={3} fill={`url(#fill-${l.key})`} dot={{ r: 4, fill: '#fff', strokeWidth: 3 }} isAnimationActive={!reduce} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export interface Slice {
  name: string;
  value: number;
  color: string;
}

export function Donut({ slices, center, caption }: { slices: Slice[]; center: number; caption: string }) {
  const reduce = useReducedMotion();
  const sum = slices.reduce((n, s) => n + s.value, 0);
  const share = (value: number) => (sum ? Math.round((value * 100) / sum) : 0);
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
      <div className="relative size-56">
        <PieChart width={224} height={224}>
          {/* пока никого нет, рисуем пустое кольцо */}
          <Pie data={sum ? slices : [{ name: '', value: 1, color: '#e8edf8' }]} dataKey="value" innerRadius={62} outerRadius={108} startAngle={90} endAngle={-270} stroke="none" isAnimationActive={!reduce}>
            {(sum ? slices : [{ color: '#e8edf8' }]).map((s, i) => <Cell key={i} fill={s.color} />)}
          </Pie>
          {sum > 0 && <Tooltip />}
        </PieChart>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <p className="text-3xl font-extrabold"><Count value={center} /></p>
          <p className="text-sm text-muted">{caption}</p>
        </div>
      </div>
      <ul className="space-y-3">
        {slices.map((s) => (
          <li key={s.name} className="flex items-start gap-2.5">
            <span className="mt-1 size-4 shrink-0 rounded" style={{ background: s.color }} aria-hidden />
            <span>
              <strong className="text-lg">{s.value}</strong> {s.name}
              <span className="block text-sm text-muted">{share(s.value)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Funnel({ stages }: { stages: { label: string; value: number; color: string }[] }) {
  const top = stages[0]?.value ?? 0;
  return (
    <ul className="space-y-4">
      {stages.map((s, i) => (
        <li key={s.label} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[11rem_1fr_3rem]">
          <span className="text-sm font-semibold">{s.label}</span>
          <span className="order-last col-span-2 h-6 overflow-hidden rounded-full bg-[#e8edf8] sm:order-none sm:col-span-1">
            <motion.span className="block h-full rounded-full" style={{ background: s.color }} initial={{ width: 0 }} animate={{ width: `${top ? (s.value * 100) / top : 0}%` }} transition={{ duration: 0.7, delay: i * 0.08 }} />
          </span>
          <strong className="text-right text-lg" data-funnel={i}>{s.value}</strong>
        </li>
      ))}
    </ul>
  );
}
