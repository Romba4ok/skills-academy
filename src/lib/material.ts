import rules from '../data/rules.json';
import { insidePoint } from '../../shared/content/material';

export interface Block {
  type: string;
  point: string;
  num?: string;
  text?: string;
  rows?: string[][];
}
export interface Section {
  num: number;
  title: string;
  blocks: Block[];
}

export const SECTIONS = rules as Section[];
export const BLOCKS: Block[] = SECTIONS.flatMap((s) => s.blocks);

/** Строки «номер блока<TAB>перевод»; в таблицах строки разделены « || », ячейки « | ». */
export function parseTranslation(files: string[]): Map<number, string> {
  const map = new Map<number, string>();
  for (const line of files.join('\n').split(/\r?\n/)) {
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const index = Number(line.slice(0, tab));
    if (map.has(index)) throw new Error(`Повтор перевода блока ${index}`);
    map.set(index, line.slice(tab + 1));
  }
  return map;
}

export const translateBlock = (block: Block, text: string): Block =>
  block.type === 'table'
    ? { ...block, rows: text.split(' || ').map((row) => row.split('|').map((cell) => cell.trim())) }
    : { ...block, text };

/** Блоки урока в порядке документа. `translation` — перевод по номерам блоков. */
export function materialFor(refs: string[], translation?: Map<number, string>): Block[] {
  return BLOCKS.flatMap((block, i) => {
    if (!refs.some((ref) => insidePoint(block.point, ref))) return [];
    const text = translation?.get(i);
    return [text === undefined ? block : translateBlock(block, text)];
  });
}

const words = (b: Block) => (b.text ?? b.rows?.flat().join(' ') ?? '').split(/\s+/).length;
const topic = (b: Block) => b.point.split('.').slice(0, 2).join('.');
const STEP_MIN = 220;
const STEP_MAX = 420;

/**
 * Делит материал урока на порции для чтения по шагам. Границы считаются по оригиналу,
 * поэтому номер шага не меняется при смене языка.
 */
export function materialSteps(refs: string[], translation?: Map<number, string>): Block[][] {
  const source = materialFor(refs);
  const shown = materialFor(refs, translation);
  const starts = [0];
  let size = 0;
  source.forEach((block, i) => {
    const prev = source[i - 1];
    // заголовки идут вместе с текстом под ними
    if (prev && prev.type !== 'heading') {
      let next = words(block);
      for (let j = i; source[j]?.type === 'heading' && source[j + 1]; j++) next += words(source[j + 1]!);
      const newTopic = topic(prev) !== topic(block);
      if ((newTopic && size >= STEP_MIN) || (size >= STEP_MIN / 2 && size + next > STEP_MAX)) {
        starts.push(i);
        size = 0;
      }
    }
    size += words(block);
  });
  return starts.map((from, n) => shown.slice(from, starts[n + 1]));
}
