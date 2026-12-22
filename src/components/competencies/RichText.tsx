import type { ReactNode } from 'react';

/**
 * Текст эксперта с простой разметкой: «## заголовок», «- пункт» или «• пункт», «1. пункт», **жирный**, пустая строка между абзацами.
 * Ссылки http(s) становятся кликабельными. HTML не разбирается: всё выводится как текст.
 */
type Block =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'ul' | 'ol'; items: string[] };

const HEADING = /^#{1,4}\s+(.+)$/;
const BULLET = /^(?:[-*•])\s+(.+)$/;
const NUMBER = /^\d{1,2}[.)]\s+(.+)$/;

function parse(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
    paragraph = [];
  };
  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    const heading = HEADING.exec(line);
    const bullet = BULLET.exec(line);
    const number = NUMBER.exec(line);
    if (!line) flush();
    else if (heading) {
      flush();
      blocks.push({ type: 'heading', text: heading[1]! });
    } else if (bullet || number) {
      flush();
      const type = bullet ? 'ul' : 'ol';
      const text = (bullet ?? number)![1]!;
      const last = blocks[blocks.length - 1];
      if (last && last.type === type) last.items.push(text);
      else blocks.push({ type, items: [text] });
    } else paragraph.push(line);
  }
  flush();
  return blocks;
}

const INLINE = /(\*\*[^*\n]+\*\*|https?:\/\/[^\s<>"']+)/g;

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (/^https?:\/\//.test(part)) {
      const url = part.replace(/[.,;:!?)]+$/, '');
      return (
        <span key={i}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-brand-strong underline underline-offset-2">{url}</a>
          {part.slice(url.length)}
        </span>
      );
    }
    return part;
  });
}

export function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-4 text-[1.05rem] leading-relaxed">
      {parse(text).map((b, i) => {
        if (b.type === 'heading') return <h3 key={i} className="pt-2 text-xl font-extrabold first:pt-0">{inline(b.text)}</h3>;
        if (b.type === 'paragraph') return <p key={i} className="whitespace-pre-line">{inline(b.text)}</p>;
        const Tag = b.type;
        return (
          <Tag key={i} className={`space-y-1.5 pl-6 marker:font-bold marker:text-brand-strong ${b.type === 'ul' ? 'list-disc' : 'list-decimal'}`}>
            {b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}
          </Tag>
        );
      })}
    </div>
  );
}
