import { FIELD_MAP, FIELDS_BY_GROUP } from '../schema/fields';
import type { CardValues, FieldDef, Scale } from '../types';
import { formatValue } from './format';

export const SCALE_RULE: Record<Scale, string> = {
  sfw: '尺度：全年龄向。不写性描写，不写露骨的身体细节。',
  explicit: '尺度：全开。允许露骨的身体与性描写，用词直接，不必含蓄。',
};

const fmt = (v: unknown, field?: FieldDef): string => formatValue(v, { field });

/** 最小上下文：同组已填字段 + 基础组关键字段。不带整张卡，省 token。 */
export function contextSnapshot(field: FieldDef, values: CardValues): string {
  const seen = new Set<string>();
  const lines: string[] = [];

  const push = (path: string) => {
    if (path === field.path || seen.has(path)) return;
    const f = FIELD_MAP[path];
    if (!f) return;
    const s = fmt(values[path], f);
    if (!s) return;
    seen.add(path);
    lines.push(`${f.label}：${s}`);
  };

  for (const f of FIELDS_BY_GROUP[field.group] ?? []) push(f.path);

  const globalKeys = [
    'basic.name',
    'basic.gender',
    'basic.age',
    'basic.identity',
    'basic.tagline',
    'personality.traits',
    'personality.flaws',
    'speech.tone',
    'speech.honorific',
    'speech.verbalTic',
    'appearance.height',
    'appearance.build',
  ];
  for (const k of globalKeys) push(k);

  return lines.join('\n');
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export function buildGenerateMessages(field: FieldDef, values: CardValues, scale: Scale): ChatMessage[] {
  const ctx = contextSnapshot(field, values);
  const system = [
    '你是中文角色卡编辑助手，为语C（文字角色扮演）写人物设定。',
    SCALE_RULE[scale],
    '只输出这一栏的内容本身：不要解释、不要加引号、不要加编号、不要复述字段名、不要写「以下是」。',
    field.verbose ? '直接写正文。' : '尽量短，一句话说完。',
  ].join('\n');

  const user = [
    ctx ? `角色已知设定：\n${ctx}` : '角色暂无设定，由你自由发挥。',
    '',
    `请写出「${field.label}」这一栏。`,
    field.aiHint ? `要求：${field.aiHint}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

export function buildInspireMessages(field: FieldDef, values: CardValues, scale: Scale, count = 5): ChatMessage[] {
  const ctx = contextSnapshot(field, values);
  const system = [
    '你是中文角色卡编辑助手。',
    SCALE_RULE[scale],
    `只输出一个 JSON 数组，包含 ${count} 个候选字符串，不要 markdown 代码块、不要解释、不要编号。`,
    '每个候选不超过 30 个字。候选之间要有明显差异，不要同义改写。',
  ].join('\n');

  const user = [
    ctx ? `角色已知设定：\n${ctx}` : '角色暂无设定，由你自由发挥。',
    '',
    `给出 ${count} 个「${field.label}」的候选。`,
    field.aiHint ? `要求：${field.aiHint}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/** 从模型输出里抽出 JSON 数组，容忍 ```json 包裹与前后废话 */
export function parseCandidates(raw: string): string[] {
  const cleaned = raw
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start >= 0 && end > start) {
    try {
      const arr = JSON.parse(cleaned.slice(start, end + 1));
      if (Array.isArray(arr)) {
        return arr
          .map((x) => String(x).trim())
          .filter(Boolean)
          .slice(0, 8);
      }
    } catch {
      /* fall through */
    }
  }
  // 退化：按行拆
  return cleaned
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s\-*\d.、)）]+/, '').trim())
    .filter((l) => l && l.length <= 60)
    .slice(0, 8);
}
