import type { CardValues } from '../types';
import { bodyGender, effectiveBasis, presentationGender, pronounOf } from '../engine/gender';

/**
 * 声明式联动规则。
 * 四种模式的落地形式：
 *   keep   → 把候选收窄到这一组（filter）
 *   drop   → 从候选里删掉
 *   boost  → 不删，只加权置顶（骰子优先抽到）
 *   append → 追加候选
 * derive（性别→代称、身高体重→体型）由 autoDerive() 单独处理，避免和 filter 打架。
 */
export interface LinkRule {
  id: string;
  target: string;
  when: (v: CardValues) => boolean;
  keep?: string[];
  drop?: string[];
  boost?: string[];
  append?: string[];
}

const num = (v: CardValues, path: string, fallback = NaN): number => {
  const raw = v[path];
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw ?? ''));
  return Number.isFinite(n) ? n : fallback;
};

/** 身份 → 衣着候选（boost） */
const OUTFIT_BY_IDENTITY: Record<string, string[]> = {
  学生: ['校服', '连帽卫衣', '运动服'],
  实习生: ['常服', '亚麻衬衫'],
  绘图师: ['连帽卫衣', '亚麻衬衫'],
  自由撰稿人: ['针织开衫', '常服'],
  中学教师: ['针织开衫', '常服', '西装'],
  护士: ['白大褂', '制服'],
  实习医生: ['白大褂'],
  外科医生: ['白大褂'],
  法医: ['白大褂'],
  刑警: ['制服', '皮夹克'],
  巡警: ['制服'],
  律师: ['西装'],
  检察官: ['西装'],
  会计: ['西装'],
  审计师: ['西装'],
  银行柜员: ['制服', '西装'],
  程序员: ['连帽卫衣', '常服'],
  产品经理: ['常服', '针织开衫'],
  游戏策划: ['连帽卫衣'],
  'UI 设计师': ['常服', '连帽卫衣'],
  摄影师: ['工装', '机能风'],
  插画师: ['常服', '连帽卫衣'],
  乐手: ['皮夹克', '古着'],
  歌手: ['礼裙', '皮夹克'],
  演员: ['礼裙', '西装'],
  舞者: ['紧身衣'],
  编剧: ['常服'],
  咖啡师: ['制服', '常服'],
  调酒师: ['制服', '西装'],
  厨师: ['制服'],
  面包师: ['制服'],
  甜品店主: ['制服', '常服'],
  花店老板: ['常服', '亚麻衬衫'],
  书店店主: ['针织开衫'],
  古董商: ['西装', '古着'],
  快递员: ['制服', '运动服'],
  网约车司机: ['常服'],
  维修工: ['工装'],
  电工: ['工装'],
  木匠: ['工装'],
  钟表匠: ['工装', '亚麻衬衫'],
  裁缝: ['常服', '亚麻衬衫'],
  理发师: ['常服', '皮夹克'],
  图书管理员: ['针织开衫', '常服'],
  档案员: ['常服'],
  记者: ['风衣', '常服'],
  编辑: ['常服'],
  翻译: ['常服', '西装'],
  导游: ['运动服', '常服'],
  古物修复师: ['白大褂', '工装'],
  野生动物摄影师: ['工装', '机能风'],
  海洋研究员: ['工装', '运动服'],
  植物学助理: ['工装'],
  气象站观测员: ['工装', '军装'],
  地质勘探员: ['工装', '机能风'],
  退役军医: ['军装', '常服'],
  退役狙击手: ['军装', '机能风'],
  私教: ['运动服', '紧身衣'],
  拳击教练: ['运动服'],
  攀岩向导: ['机能风', '运动服'],
  潜水教练: ['紧身衣', '运动服'],
  外卖骑手: ['制服'],
  夜市摊主: ['常服', '工装'],
  民宿房东: ['常服', '亚麻衬衫'],
  代驾: ['常服'],
  赏金猎人: ['皮夹克', '皮甲'],
  掮客: ['西装', '风衣'],
  情报贩子: ['风衣', '西装'],
  守夜人: ['长袍', '风衣'],
  流浪乐手: ['古着', '皮夹克'],
  街头画师: ['常服', '工装'],
  拾荒者: ['工装'],
  隐修者: ['僧袍', '长袍'],
  退休老人: ['常服', '针织开衫'],
  无业者: ['居家服', '常服'],
};

/** 身份 → 用词偏好（boost） */
const VOCAB_BY_IDENTITY: Record<string, string[]> = {
  中学教师: ['书面语', '文言'],
  图书管理员: ['书面语', '文言'],
  档案员: ['书面语'],
  翻译: ['书面语', '外语夹杂'],
  编辑: ['书面语', '长句绕'],
  校对: ['书面语'],
  律师: ['书面语', '长句绕'],
  检察官: ['书面语'],
  外科医生: ['医学术语'],
  实习医生: ['医学术语'],
  护士: ['医学术语'],
  法医: ['医学术语'],
  退役军医: ['医学术语', '军事用语'],
  退役狙击手: ['军事用语', '短句为主'],
  刑警: ['短句为主', '粗口'],
  巡警: ['短句为主'],
  程序员: ['术语', '网络俚语'],
  'UI 设计师': ['术语', '网络俚语'],
  游戏策划: ['术语', '网络俚语'],
  外卖骑手: ['网络俚语', '粗口'],
  夜市摊主: ['粗口', '方言腔'],
  街头画师: ['方言腔'],
  流浪乐手: ['诗化', '方言腔'],
  歌手: ['诗化'],
  诗人: ['诗化', '文言'],
  隐修者: ['文言', '诗化'],
  拾荒者: ['粗口', '短句为主'],
  赏金猎人: ['粗口', '短句为主'],
  情报贩子: ['术语', '外语夹杂'],
  掮客: ['外语夹杂', '长句绕'],
};

const identityOf = (v: CardValues): string => String(v['basic.identity'] ?? '').trim();
/** 性别是自由输入 + 联动按钮，一律先解析成基准再联动 */
const bodyOf = (v: CardValues) => bodyGender(effectiveBasis(v));
const lookOf = (v: CardValues) => presentationGender(effectiveBasis(v));

const outfitRules: LinkRule[] = Object.entries(OUTFIT_BY_IDENTITY).map(([identity, boost]) => ({
  id: `L8:${identity}`,
  target: 'appearance.outfit',
  when: (v) => identityOf(v) === identity,
  boost,
}));

const vocabRules: LinkRule[] = Object.entries(VOCAB_BY_IDENTITY).map(([identity, boost]) => ({
  id: `L10:${identity}`,
  target: 'speech.vocabPref',
  when: (v) => identityOf(v) === identity,
  boost,
}));

export const RULES: LinkRule[] = [
  /* L3 外形基准 → 发型 */
  {
    id: 'L3-m',
    target: 'appearance.hairStyle',
    when: (v) => lookOf(v) === '男',
    keep: ['短发', '寸头', '板寸', '背头', '侧分', '中分', '长发', '及肩发', '碎发', '半扎发'],
  },
  {
    id: 'L3-f',
    target: 'appearance.hairStyle',
    when: (v) => lookOf(v) === '女',
    keep: [
      '长发', '及肩发', '短发', '齐耳短发', '马尾', '低马尾', '双马尾', '丸子头',
      '编发', '侧分', '中分', '盘发', '卷发', '直发', '半扎发', '碎发',
    ],
  },
  /* L4 身体基准 → 体型 */
  {
    id: 'L4-m',
    target: 'appearance.build',
    when: (v) => bodyOf(v) === '男',
    keep: ['瘦削', '清瘦', '匀称', '健壮', '肌肉', '微胖', '魁梧', '颀长'],
  },
  {
    id: 'L4-f',
    target: 'appearance.build',
    when: (v) => bodyOf(v) === '女',
    keep: ['瘦削', '纤细', '清瘦', '匀称', '丰满', '微胖', '颀长'],
  },
  /* L6 / L7 年龄 → 身份 */
  {
    id: 'L6',
    target: 'basic.identity',
    when: (v) => num(v, 'basic.age') < 18,
    boost: ['学生', '实习生', '外卖骑手', '流浪乐手'],
  },
  {
    id: 'L7',
    target: 'basic.identity',
    when: (v) => num(v, 'basic.age') >= 60,
    boost: ['退休老人', '隐修者', '守夜人', '古董商'],
  },
  /* L8 / L10 身份 → 衣着 / 用词 */
  ...outfitRules,
  ...vocabRules,
];

/** 求某字段在当前已填值下经过滤/加权后的候选集 */
export function resolveOptions(
  path: string,
  values: CardValues,
  base: () => string[]
): string[] {
  let opts = [...base()];
  for (const r of RULES) {
    if (r.target !== path || !r.when(values)) continue;
    if (r.keep) {
      const kept = r.keep.filter((k) => opts.includes(k));
      opts = kept.length ? kept : [...r.keep];
    }
    if (r.drop) opts = opts.filter((o) => !r.drop!.includes(o));
    if (r.boost) {
      const boosted = r.boost.filter((b) => opts.includes(b));
      opts = [...boosted, ...opts.filter((o) => !boosted.includes(o))];
    }
    if (r.append) opts = [...opts, ...r.append.filter((a) => !opts.includes(a))];
  }
  return opts;
}

/**
 * BMI → 体型。返回候选集里真实存在的那一个。
 *
 * 旧实现在 BMI ≥ 28 时直接 return null，于是体型永远停在第一次算出的值上——
 * 你把体重拉到 120kg 它还是「瘦削」。现在每个区间都给一组偏好词，
 * 取候选集里第一个存在的，所以男女各自的词表都能正确命中。
 */
const BMI_BUCKETS: { max: number; prefer: string[] }[] = [
  { max: 18.5, prefer: ['瘦削', '纤细', '清瘦'] },
  { max: 24, prefer: ['匀称'] },
  { max: 28, prefer: ['微胖', '丰满', '匀称'] },
  { max: Infinity, prefer: ['丰满', '魁梧', '壮硕', '微胖', '健壮'] },
];

export function bmiValue(heightCm?: unknown, weightKg?: unknown): number | null {
  const h = typeof heightCm === 'number' ? heightCm : parseFloat(String(heightCm ?? ''));
  const w = typeof weightKg === 'number' ? weightKg : parseFloat(String(weightKg ?? ''));
  if (!Number.isFinite(h) || !Number.isFinite(w) || h <= 0 || w <= 0) return null;
  return w / Math.pow(h / 100, 2);
}

export function bmiBuild(
  heightCm: unknown,
  weightKg: unknown,
  candidates: string[] = []
): string | null {
  const bmi = bmiValue(heightCm, weightKg);
  if (bmi === null) return null;
  const bucket = BMI_BUCKETS.find((b) => bmi < b.max)!;
  return bucket.prefer.find((p) => candidates.includes(p)) ?? null;
}

/**
 * 派生值：只返回应该被自动写入的值。
 * 调用方（store）负责跳过 locks 里的字段。
 */
export function autoDerive(
  values: CardValues,
  resolve: (path: string) => string[]
): Record<string, string> {
  const out: Record<string, string> = {};

  const pron = pronounOf(effectiveBasis(values));
  if (pron) out['basic.pronouns'] = pron;

  const build = bmiBuild(
    values['appearance.height'],
    values['appearance.weight'],
    resolve('appearance.build')
  );
  if (build) out['appearance.build'] = build;

  return out;
}

/** 现有值是否已不在候选集里（用于 ⚠ 角标）。没有候选集的字段（纯手填）永不判为不符。 */
export function isStale(path: string, value: unknown, opts: string[]): boolean {
  if (opts.length === 0) return false;
  if (value === undefined || value === null || value === '') return false;
  if (Array.isArray(value)) return value.some((v) => typeof v === 'string' && v !== '' && !opts.includes(v));
  if (typeof value === 'string') return !opts.includes(value);
  return false;
}
