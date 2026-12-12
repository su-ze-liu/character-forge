export type Scale = 'sfw' | 'explicit';

export const SCALE_ORDER: Record<Scale, number> = { sfw: 0, explicit: 1 };

export type WidgetType =
  | 'text'
  | 'longtext'
  | 'lines'
  | 'radio'
  | 'combo'
  | 'multitag'
  | 'number'
  | 'slider'
  | 'color'
  | 'switch'
  | 'table'
  | 'textchoice'
  | 'expandpick'
  | 'multislider'
  | 'date';

/** 多滑块字段里的一个滑块 */
export interface RangeDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** 这个围度具体量的是哪里 */
  desc?: string;
  /** 参考百分位 [P5, P50, P95]，按性别 */
  ref?: { male: [number, number, number]; female: [number, number, number] };
}

/** 表格型字段的一列 */
export interface TableColumn {
  key: string;
  label: string;
  placeholder?: string;
  /** 这一列的候选来自字段词库 */
  fromBank?: boolean;
  width?: string;
}

/** 表格型字段的一行 */
export type TableRow = Record<string, string>;

export interface FieldDef {
  /** 全局唯一的点路径键：group.key */
  path: string;
  group: string;
  key: string;
  label: string;
  widget: WidgetType;
  /** 可见所需的最低尺度 */
  minScale: Scale;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  /** number / slider */
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** multitag / lines */
  maxTags?: number;
  lineCount?: number;
  linePlaceholder?: string;
  /** table：列定义，一行一条记录 */
  table?: TableColumn[];
  /** table：初始行数 */
  tableRows?: number;
  /** multislider：多个带标签的滑块 */
  ranges?: RangeDef[];
  /** 快捷按钮组（textchoice 用），与 bank 分开：bank 给骰子，chips 给人点 */
  chips?: string[];
  /** 快捷按钮写入哪个字段（默认写自己）。用于「按钮只联动别的东西」 */
  chipsPath?: string;
  /** 不在表单里渲染，但仍然随卡片导出 */
  hidden?: boolean;
  /** 选项来源（wordbank key），radio/combo/multitag 用 */
  bank?: string;
  /** 按性别切换词库：不同性别用不同的库（性器官这类） */
  bankGender?: { male: string; female: string; other?: string };
  allowCustom?: boolean;
  /** 骰子策略 */
  dice?: 'name' | 'bank' | 'number' | 'color' | 'compose' | 'none';
  /** compose 骰子用的模板，{xxx} 会被已填字段替换 */
  diceTemplate?: string;
  /** 给 AI 单字段生成用的附加指令 */
  aiHint?: string;
  /** AI 生成时是否要求长文本（更长 token 预算） */
  verbose?: boolean;
}

export interface GroupDef {
  id: string;
  label: string;
  icon: string;
  desc: string;
}

export interface CardColor {
  hex: string;
  label: string;
}

/** 扁平存储：键为 `${group}.${key}` */
export type CardValues = Record<string, unknown>;

export interface Card {
  id: string;
  title: string;
  scale: Scale;
  createdAt: string;
  updatedAt: string;
  values: CardValues;
  locks: string[];
}

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
}
