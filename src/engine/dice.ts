import type { CardColor, CardValues, FieldDef, TableRow } from '../types';
import { COLOR_PALETTE } from '../wordbank/banks';
import {
  eraOfAge,
  ZH_COMPOUND_SURNAMES,
  ZH_MOST_DUPLICATED,
  ZH_NEUTRAL_NAMES,
  ZH_SURNAMES,
} from '../wordbank/names-zh';
import { WEST_BOY, WEST_GIRL, WEST_SURNAME } from '../wordbank/names-west';
import { bodyGender, effectiveBasis, type GenderBasis } from './gender';

export type NameSystem = 'zh' | 'west';

const rand = (n: number) => Math.floor(Math.random() * n);
export const pick = <T>(arr: T[]): T => arr[rand(arr.length)];

/**
 * 加权取样：联动 boost 过的候选排在前面，这里给前 6 个 55% 的命中率，
 * 让「身份→衣着」这类联动真的能被感受到，同时保留长尾。
 */
export function pickWeighted(opts: string[]): string {
  if (opts.length === 0) return '';
  if (opts.length > 6 && Math.random() < 0.55) return pick(opts.slice(0, 6));
  return pick(opts);
}

/**
 * 常用名加权：数组顺序 = 真实排名，按 Zipf 分布取样。
 *   第 1 名权重 1，第 n 名权重 1 / n^α。
 * α 取 0.6（标准 Zipf 是 1）：姓氏池 160 条时"李"约占 5.7%，接近真实人口占比 7.9%；
 * 年代名字池只有 10 条，α 再高会出现"连抽十次五次浩宇"，反而不好用。
 * 想更集中就把 α 调大，想更平均就调小。
 */
export function pickRankedWeighted<T>(arr: T[], alpha = 0.6): T {
  if (arr.length === 0) return undefined as unknown as T;
  if (arr.length === 1) return arr[0];
  const weights = arr.map((_, i) => 1 / Math.pow(i + 1, alpha));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < arr.length; i++) {
    r -= weights[i];
    if (r <= 0) return arr[i];
  }
  return arr[arr.length - 1];
}

export interface NameParts {
  surname: string;
  given: string;
}

const WEST_SPLIT = /[·•・.\u00B7\u2027\s]+/;

/** 把现有姓名拆成「姓 + 名」。拆不出来（比如用户填了个外号）就返回 null。 */
export function splitName(name: unknown, system: NameSystem): NameParts | null {
  const s = String(name ?? '').trim();
  if (!s) return null;
  if (system === 'west') {
    const parts = s.split(WEST_SPLIT).filter(Boolean);
    if (parts.length >= 2) {
      return { given: parts.slice(0, -1).join(''), surname: parts[parts.length - 1] };
    }
    return null;
  }
  const compound = ZH_COMPOUND_SURNAMES.find((c) => s.startsWith(c));
  if (compound) return { surname: compound, given: s.slice(compound.length) };
  return { surname: s.slice(0, 1), given: s.slice(1) };
}

export function joinName(p: NameParts, system: NameSystem): string {
  if (system === 'west') return p.given ? `${p.given}·${p.surname}` : p.surname;
  return `${p.surname}${p.given}`;
}

export function rollSurname(system: NameSystem): string {
  if (system === 'west') return pickRankedWeighted(WEST_SURNAME).zh;
  return Math.random() < 0.04
    ? pickRankedWeighted(ZH_COMPOUND_SURNAMES)
    : pickRankedWeighted(ZH_SURNAMES);
}

export function rollGiven(basis: GenderBasis, system: NameSystem, age?: unknown): string {
  const g = bodyGender(basis);
  if (system === 'west') {
    const firsts = g === '女' ? WEST_GIRL : g === '男' ? WEST_BOY : [...WEST_BOY, ...WEST_GIRL];
    return pickRankedWeighted(firsts).zh;
  }
  const era = eraOfAge(age);
  if (g === '女') return pickRankedWeighted(era.female);
  if (g === '男') return pickRankedWeighted(era.male);
  return pickRankedWeighted(ZH_NEUTRAL_NAMES);
}

/**
 * 姓名：真实姓氏 + 真实名字，按真实排名加权。部件全部来自公开统计，只有配对关系是新的。
 * 中文按角色年龄推算出生年代；西式输出中文音译的「名·姓」。
 * 名字跟身体基准走：扶她用女性名，伪娘用男性名。
 */
export function rollName(basis: GenderBasis, system: NameSystem, age?: unknown): string {
  const g = bodyGender(basis);
  // 约 4% 直接命中「全国重名最多的姓名」，还原真实世界的撞名感（仅中文）
  if (system === 'zh' && Math.random() < 0.04) {
    const dupes = ZH_MOST_DUPLICATED.filter((d) =>
      g === '男' ? d.gender === '男' : g === '女' ? d.gender === '女' : true
    );
    if (dupes.length) return pickRankedWeighted(dupes).name;
  }
  return joinName(
    { surname: rollSurname(system), given: rollGiven(basis, system, age) },
    system
  );
}

/** 只重掷没被锁住的那一半 */
export function rollNamePartial(
  basis: GenderBasis,
  system: NameSystem,
  age: unknown,
  current: unknown,
  lockSurname: boolean,
  lockGiven: boolean
): string {
  const parts = splitName(current, system);
  if (!parts) return rollName(basis, system, age);
  return joinName(
    {
      surname: lockSurname ? parts.surname : rollSurname(system),
      given: lockGiven ? parts.given : rollGiven(basis, system, age),
    },
    system
  );
}

const HEIGHT_PRESETS: Record<string, [number, number]> = {
  男: [165, 192],
  女: [152, 178],
  其他: [150, 192],
};

const WEIGHT_PRESETS: Record<string, [number, number]> = {
  男: [52, 92],
  女: [42, 72],
  其他: [42, 92],
};

/** 模板拼接：任何一个占位符为空就放弃，返回 null */
export function compose(tpl: string, values: CardValues): string | null {
  let missing = false;
  const out = tpl.replace(/\{([\w.]+)\}/g, (_, path: string) => {
    const v = values[path];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) {
      missing = true;
      return '';
    }
    if (Array.isArray(v)) return v.join('、');
    if (typeof v === 'object' && v !== null && 'label' in (v as CardColor)) return (v as CardColor).label;
    return String(v);
  });
  if (missing) return null;
  return out
    .split('｜')
    .map((s) => s.trim())
    .filter((s) => s && s !== '与' && s !== '的拉扯')
    .join('｜');
}

/**
 * 掷一个字段。不联网、不改其他字段。
 * opts() 返回「经过联动过滤/加权」的候选集。
 */
export function rollField(
  field: FieldDef,
  values: CardValues,
  opts: () => string[],
  nameSystem: NameSystem
): unknown {
  switch (field.dice) {
    case 'name':
      return rollName(effectiveBasis(values), nameSystem, values['basic.age']);

    case 'bank': {
      const pool = opts();
      if (field.widget === 'table') {
        // 表格：按候选抽 2–3 行，只填第一列，其余列留空给用户写
        const firstKey = field.table?.[0]?.key ?? 'name';
        const rows: TableRow[] = [];
        const used = new Set<string>();
        const want = 2 + rand(2);
        for (let i = 0; i < want; i++) {
          const v = pickWeighted(pool);
          if (!v || used.has(v)) continue;
          used.add(v);
          rows.push({ [firstKey]: v });
        }
        return rows;
      }
      if (field.widget === 'multitag') {
        const want = 1 + rand(Math.min(3, Math.max(1, (field.maxTags ?? 3) - 0)));
        const out: string[] = [];
        for (let i = 0; i < want && out.length < (field.maxTags ?? 3); i++) {
          const v = pickWeighted(pool);
          if (v && !out.includes(v)) out.push(v);
        }
        return out;
      }
      return pickWeighted(pool);
    }

    case 'number': {
      if (field.path === 'basic.age') {
        // 常用年龄区间：16–55，偶尔给出更老的
        return Math.random() < 0.85 ? 16 + rand(40) : 8 + rand(70);
      }
      const body = bodyGender(effectiveBasis(values));
      if (field.path === 'appearance.height') {
        const [lo, hi] = HEIGHT_PRESETS[body] ?? [150, 192];
        return lo + rand(hi - lo + 1);
      }
      if (field.path === 'appearance.weight') {
        const [lo, hi] = WEIGHT_PRESETS[body] ?? [45, 85];
        return lo + rand(hi - lo + 1);
      }
      const min = field.min ?? 0;
      const max = field.max ?? 100;
      return Math.round(min + Math.random() * (max - min));
    }

    case 'color':
      return pick(COLOR_PALETTE);

    case 'compose': {
      const s = compose(field.diceTemplate ?? '', values);
      return s || undefined;
    }

    default:
      return undefined;
  }
}
