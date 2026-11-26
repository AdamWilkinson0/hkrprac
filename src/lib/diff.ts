import { diffLines } from 'diff';
import type { ReviewFile } from '../types';

export interface DiffRow {
  type: 'ctx' | 'add' | 'del';
  oldNo?: number;
  newNo?: number;
}

export interface SplitRow {
  left?: DiffRow; // ctx or del
  right?: DiffRow; // ctx or add
}

function splitValue(value: string): string[] {
  const parts = value.split('\n');
  if (parts[parts.length - 1] === '') parts.pop();
  return parts;
}

export function unifiedRows(file: ReviewFile): DiffRow[] {
  const newCount = file.content.split('\n').length;
  if (file.base === undefined) {
    return Array.from({ length: newCount }, (_, i) => ({ type: 'ctx', oldNo: i + 1, newNo: i + 1 }));
  }
  const base = file.base === '' ? '' : file.base + '\n';
  const changes = diffLines(base, file.content + '\n');
  const rows: DiffRow[] = [];
  let o = 1;
  let n = 1;
  for (const ch of changes) {
    const count = splitValue(ch.value).length;
    for (let i = 0; i < count; i++) {
      if (ch.added) rows.push({ type: 'add', newNo: n++ });
      else if (ch.removed) rows.push({ type: 'del', oldNo: o++ });
      else rows.push({ type: 'ctx', oldNo: o++, newNo: n++ });
    }
  }
  return rows;
}

export function splitRows(rows: DiffRow[]): SplitRow[] {
  const out: SplitRow[] = [];
  let i = 0;
  while (i < rows.length) {
    const r = rows[i];
    if (r.type === 'ctx') {
      out.push({ left: r, right: r });
      i++;
      continue;
    }
    const dels: DiffRow[] = [];
    const adds: DiffRow[] = [];
    while (i < rows.length && rows[i].type === 'del') dels.push(rows[i++]);
    while (i < rows.length && rows[i].type === 'add') adds.push(rows[i++]);
    const len = Math.max(dels.length, adds.length);
    for (let k = 0; k < len; k++) out.push({ left: dels[k], right: adds[k] });
  }
  return out;
}

export function diffStats(file: ReviewFile): { added: number; removed: number } {
  if (file.base === undefined) return { added: 0, removed: 0 };
  const rows = unifiedRows(file);
  return {
    added: rows.filter((r) => r.type === 'add').length,
    removed: rows.filter((r) => r.type === 'del').length,
  };
}
