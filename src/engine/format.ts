import type { CardColor, FieldDef, TableRow } from '../types';

const isRow = (v: unknown): v is TableRow =>
  Boolean(v) && typeof v === 'object' && ('name' in (v as object) || 'note' in (v as object));

const isColor = (v: unknown): v is CardColor =>
  Boolean(v) && typeof v === 'object' && 'hex' in (v as object);

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v);

export interface FormatOptions {
  /** 字段定义，用来正确渲染多滑块这类结构化值 */
  field?: FieldDef;
  /** 颜色是否带 hex */
  withHex?: boolean;
  /** 多值之间的分隔符 */
  joiner?: string;
}

/** 把任意字段值渲染成一行可读文本 */
export function formatValue(v: unknown, opts: FormatOptions = {}): string {
  const { field, withHex = false, joiner = '、' } = opts;
  if (v === undefined || v === null || v === '') return '';

  if (Array.isArray(v)) {
    return v
      .filter((x) => x !== undefined && x !== null && x !== '')
      .map((x) => formatValue(x, opts))
      .filter(Boolean)
      .join(joiner);
  }

  // 多滑块：{ waist: 78, shoulder: 42, ... } → 腰 78cm、肩 42cm
  if (field?.ranges && isPlainObject(v)) {
    const parts = field.ranges
      .map((r) => {
        const val = v[r.key];
        if (val === undefined || val === null || val === '') return '';
        return `${r.label} ${val}${r.unit ?? ''}`;
      })
      .filter(Boolean);
    return parts.join(joiner);
  }

  if (isColor(v)) return withHex ? `${v.label}（${v.hex}）` : v.label;

  if (isRow(v)) {
    const vals = Object.values(v)
      .map((x) => String(x ?? '').trim())
      .filter(Boolean);
    if (vals.length === 0) return '';
    return vals.length === 1 ? vals[0] : `${vals[0]}（${vals.slice(1).join(' · ')}）`;
  }

  if (isPlainObject(v)) {
    return Object.values(v)
      .filter((x) => x !== undefined && x !== null && x !== '')
      .join(' / ');
  }

  return String(v);
}

/** 字段是否算「空」：空串、空数组、空白表格行、未填过的多滑块 */
export function isEmptyValue(v: unknown): boolean {
  if (v === undefined || v === null || v === '') return true;

  if (Array.isArray(v)) {
    if (v.length === 0) return true;
    return v.every((x) => {
      if (typeof x === 'string') return !x.trim();
      if (isRow(x)) return Object.values(x).every((y) => !String(y ?? '').trim());
      return x === undefined || x === null || x === '';
    });
  }

  if (isPlainObject(v) && !isColor(v)) {
    const vals = Object.values(v);
    if (vals.length === 0) return true;
    return vals.every((x) => x === undefined || x === null || x === '');
  }

  return false;
}
