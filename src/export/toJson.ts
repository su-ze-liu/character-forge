import type { Card, CardValues } from '../types';
import { FIELDS } from '../schema/fields';

export const cardTitle = (card: Card): string =>
  String(card.values['basic.name'] ?? '').trim() || '未命名角色';

/** 扁平点路径 → 按组嵌套 */
function nest(values: CardValues): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const f of FIELDS) {
    let v = values[f.path];
    if (v === undefined || v === null || v === '') continue;
    // 表格：导出时清掉整行空白的占位行
    if (Array.isArray(v)) {
      v = v.filter((row) =>
        row && typeof row === 'object'
          ? Object.values(row as Record<string, unknown>).some((x) => String(x ?? '').trim() !== '')
          : String(row ?? '').trim() !== ''
      );
    }
    if (Array.isArray(v) && v.length === 0) continue;
    (out[f.group] ||= {})[f.key] = v;
  }
  return out;
}

export function cardToObject(card: Card) {
  return {
    schema: 1,
    id: card.id,
    title: cardTitle(card),
    scale: card.scale,
    createdAt: card.createdAt,
    updatedAt: card.updatedAt,
    wordbankVersion: 1,
    fields: nest(card.values),
    locks: card.locks,
  };
}

export function cardToJson(card: Card): string {
  return JSON.stringify(cardToObject(card), null, 2);
}

export function download(filename: string, content: string, mime = 'application/json') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function safeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'character';
}

/** 从导出的 JSON 还原成 Card（容忍扁平 / 嵌套两种 values） */
export function parseCard(text: string): Card {
  const raw = JSON.parse(text);
  const values: CardValues = {};

  const source = raw?.fields ?? raw?.values ?? {};
  const flatSource = raw?.values ?? {};
  const isFlat = Object.keys(flatSource).some((k) => k.includes('.'));

  if (isFlat) {
    Object.assign(values, flatSource);
  } else {
    for (const f of FIELDS) {
      const g = source?.[f.group];
      if (g && typeof g === 'object' && f.key in g) values[f.path] = g[f.key];
    }
  }

  return {
    id: String(raw?.id ?? crypto.randomUUID()),
    title: String(raw?.title ?? ''),
    scale: raw?.scale === 'explicit' ? 'explicit' : 'sfw',
    createdAt: String(raw?.createdAt ?? new Date().toISOString()),
    updatedAt: new Date().toISOString(),
    values,
    locks: Array.isArray(raw?.locks) ? raw.locks.map(String) : [],
  };
}
