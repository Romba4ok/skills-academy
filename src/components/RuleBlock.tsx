import type { Block } from '../lib/material';

export function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const lower = text.toLowerCase();
  const parts = [];
  let from = 0;
  for (let at = lower.indexOf(query); at >= 0; at = lower.indexOf(query, from)) {
    parts.push(text.slice(from, at), <mark key={at}>{text.slice(at, at + query.length)}</mark>);
    from = at + query.length;
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

/** Один фрагмент текста правил: заголовок, абзац, пункт списка или таблица. */
export function RuleBlock({ block, query = '', target = '', anchor }: { block: Block; query?: string; target?: string; anchor: boolean }) {
  const id = anchor && block.point.includes('.') ? `p-${block.point}` : undefined;
  const hit = target && block.point === target ? 'rounded-lg bg-[#fff1dd] px-2 py-1' : '';

  if (block.type === 'table' && block.rows) {
    const [head = [], ...rows] = block.rows;
    return (
      <div id={id} className="scroll-mt-24 overflow-x-auto rounded-xl border border-line" tabIndex={0} role="region" aria-label={head.join(', ')}>
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead className="bg-[#eef3ff]">
            <tr>{head.map((c, i) => <th key={i} className="border border-line p-2 text-left">{c}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>{r.map((c, j) => <td key={j} className="border border-line p-2 align-top"><Highlight text={c} query={query} /></td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const text = <Highlight text={block.text ?? ''} query={query} />;
  const num = block.num && <span className="mr-2 font-extrabold text-brand-strong">{block.num}</span>;
  if (block.type === 'heading') {
    return <h3 id={id} className={`scroll-mt-24 pt-3 text-lg font-extrabold ${hit}`}>{num}{text}</h3>;
  }
  if (block.type === 'li') {
    return (
      <p id={id} className={`flex scroll-mt-24 gap-3 pl-2 ${hit}`}>
        <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-teal" />
        <span>{text}</span>
      </p>
    );
  }
  return <p id={id} className={`scroll-mt-24 ${hit}`}>{num}{text}</p>;
}
