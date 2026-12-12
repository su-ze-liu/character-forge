import { BANKS } from './banks';
import type { CardValues, FieldDef } from '../types';
import { effectiveBasis, genitalSide } from '../engine/gender';

export { COLOR_PALETTE } from './banks';
export * from './names-zh';
export * from './names-west';

export type BankOverrides = Record<string, string[]>;

/** 固定小词库（不进 BANKS，避免被当成可覆盖的分组） */
const EXTRA: Record<string, string[]> = {
  gender: ['男', '女', '其他', '无性别'],
  pronouns: ['他', '她', 'TA', '它'],
};

export function baseOptions(key: string | undefined, fallbackKey: string, overrides: BankOverrides = {}): string[] {
  const k = key ?? fallbackKey;
  return overrides[k] ?? BANKS[k] ?? EXTRA[k] ?? [];
}

/** 解析字段最终用哪个词库键（支持按性别切库） */
export function bankKeyFor(field: FieldDef | undefined, values: CardValues): string {
  if (!field) return '';
  if (field.bankGender) {
    const side = genitalSide(effectiveBasis(values));
    if (side === 'female') return field.bankGender.female;
    if (side === 'male') return field.bankGender.male;
    return field.bankGender.other ?? field.bankGender.male;
  }
  return field.bank ?? field.key;
}

/** 一个字段的原始候选（未联动过滤），已处理性别切库与用户覆盖 */
export function optionsForField(
  field: FieldDef | undefined,
  values: CardValues,
  overrides: BankOverrides = {}
): string[] {
  const key = bankKeyFor(field, values);
  return overrides[key] ?? BANKS[key] ?? EXTRA[key] ?? [];
}

/** 所有可在设置里编辑的词库键 */
export const EDITABLE_BANKS: string[] = Object.keys(BANKS);
