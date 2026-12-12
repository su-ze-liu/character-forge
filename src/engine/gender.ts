export type GenderKey = '男' | '女' | '其他' | '无性别' | '';

/** 联动性别：按钮写入这个，性别输入框只做自由描述，两者互不覆盖 */
export type GenderBasis = '男' | '女' | '扶她' | '伪娘' | '其他' | '无性别' | '';

export const GENDER_BASIS_OPTIONS: GenderBasis[] = ['男', '女', '扶她', '伪娘', '其他', '无性别'];

/** 每个按钮代表什么，选中的会在下面显示一行说明 */
export const GENDER_BASIS_INFO: Record<string, string> = {
  男: '男性身体 · 男性器官库 · 代称「他」',
  女: '女性身体 · 女性器官库 · 代称「她」',
  扶她: '女性身体 + 女性外形 · 男性器官库 · 代称「她」',
  伪娘: '男性身体 · 女性外形（发型/服饰）· 男性器官库 · 代称「他」',
  其他: '中性体格 · 器官按男性库 · 代称「TA」',
  无性别: '中性体格 · 器官按男性库 · 代称「它」',
};

/** 身体/尺寸基准：男 · 女 · 中性 */
export function bodyGender(basis: GenderBasis): '男' | '女' | '其他' {
  if (basis === '男' || basis === '伪娘') return '男';
  if (basis === '女' || basis === '扶她') return '女';
  return '其他';
}

/** 外形基准：决定发型候选。伪娘走女性外形，扶她走女性外形 */
export function presentationGender(basis: GenderBasis): '男' | '女' | '其他' {
  if (basis === '男') return '男';
  if (basis === '女' || basis === '扶她' || basis === '伪娘') return '女';
  return '其他';
}

/** 器官词库用哪一套 */
export function genitalSide(basis: GenderBasis): 'male' | 'female' | 'other' {
  if (basis === '女') return 'female';
  if (basis === '其他' || basis === '无性别') return 'other';
  return 'male'; // 男 / 扶她 / 伪娘
}

const PRONOUN: Record<string, string> = {
  男: '他',
  伪娘: '他',
  女: '她',
  扶她: '她',
  其他: 'TA',
  无性别: '它',
};

export function pronounOf(basis: GenderBasis): string {
  return PRONOUN[basis] ?? '';
}

/**
 * 自由输入的性别描述 → 归一化键。只在没有点过联动按钮时作为兜底。
 */
export function normalizeGender(raw: unknown): GenderKey {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return '';

  if (/扶她|futa|herm/.test(s)) return '女';
  if (/伪娘|otokonoko|trap/.test(s)) return '男';
  if (/无性别|无性|agender|neutrois|genderless/.test(s)) return '无性别';
  if (/其他|other|non-?binary|非二元|双性|间性|fluid/.test(s)) return '其他';

  // 英文先判，避免 "female" 里的 "male" 误命中
  if (/female|woman|^f$|^w$/.test(s)) return '女';
  if (/男性|男生|男孩子|^男/.test(s)) return '男';
  if (/女性|女生|女孩子|^女/.test(s)) return '女';
  if (/male|man|^m$/.test(s)) return '男';

  return '其他';
}

/**
 * 取真正生效的联动基准：优先用按钮写入的 genderBasis，
 * 没点过按钮时才去解析性别输入框的文字。
 */
export function effectiveBasis(values: {
  'basic.genderBasis'?: unknown;
  'basic.gender'?: unknown;
}): GenderBasis {
  const raw = String(values['basic.genderBasis'] ?? '').trim() as GenderBasis;
  if (raw) return raw;
  return normalizeGender(values['basic.gender']) as GenderBasis;
}
