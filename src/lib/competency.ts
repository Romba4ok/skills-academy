import type { L, Lang } from '../../shared/types';

/** Текст на языке сайта; если его нет, то на другом: эксперт мог написать только на одном языке. */
export const pickText = (value: L, lang: Lang): string =>
  value[lang].trim() || value.ru.trim() || value.kk.trim();

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`;
}

/** +77011234567 → +7 701 123 45 67 (только для вида). */
export function formatPhone(phone: string): string {
  const m = /^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  return m ? `+7 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : phone;
}

export type ContactLink = { href: string; external: boolean } | null;

/** Из контакта эксперта (одна или несколько записей через запятую) берёт первую, которую можно открыть: почта, Telegram, телефон. */
export function contactLink(contact: string): ContactLink {
  for (const part of contact.split(/[,;\n]/).map((p) => p.trim()).filter(Boolean)) {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(part)) return { href: `mailto:${part}`, external: false };
    const tg = /^(?:https?:\/\/)?(?:t\.me\/|telegram\.me\/)([A-Za-z0-9_]{4,32})$/i.exec(part) ?? /^@([A-Za-z0-9_]{4,32})$/.exec(part);
    if (tg) return { href: `https://t.me/${tg[1]}`, external: true };
    const digits = part.replace(/[\s()\-.]/g, '');
    if (/^\+?\d{10,15}$/.test(digits)) return { href: `tel:${digits.startsWith('+') ? digits : `+${digits}`}`, external: false };
  }
  return null;
}
