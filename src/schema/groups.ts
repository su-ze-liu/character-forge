import type { GroupDef } from '../types';

export const GROUPS: GroupDef[] = [
  { id: 'basic', label: '基础', icon: '一', desc: '姓名、性别、年龄、身份、代称、一句话概括' },
  { id: 'appearance', label: '外貌与身体', icon: '二', desc: '身高体重体型、发色瞳色、面部特征、衣着' },
  { id: 'personality', label: '性格与内在', icon: '三', desc: '核心特质、缺陷、怪癖、价值观、内在矛盾' },
  { id: 'speech', label: '语言风格', icon: '四', desc: '语气、敬语、口癖、标志台词、示范台词' },
  { id: 'relation', label: '关系', icon: '五', desc: '关系网、家人、势力立场、阶层与实力' },
  { id: 'life', label: '生活', icon: '六', desc: '必需品、饮食、居住、经济、其他、故事' },
];

export const GROUP_MAP: Record<string, GroupDef> = Object.fromEntries(
  GROUPS.map((g) => [g.id, g])
);
