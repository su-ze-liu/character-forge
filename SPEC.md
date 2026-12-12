# 人物生成器 · 字段规格表 v1

> 表单优先的角色卡编辑器。手动填写是主路径；骰子（本地随机）、✨（AI 写这一栏）、💡（AI 给候选）是三种可选加速器。
> 单角色为主 + 卡片库。输出纯 JSON。技术栈 Vite + React + TypeScript。

---

## 0. 核心原则

1. **手填优先**：所有字段默认可手填，AI 永远只是"某一栏的替补"，不接管整卡。
2. **单字段隔离**：✨/💡 只改动它所属的那一栏，其他字段一律锁死。
3. **零成本随机**：🎲 不联网、不花钱、瞬时完成，是"不知道填什么"的第一道解法。
4. **可复现**：每张卡带 `wordbankVersion` 和字段值快照，导出即自包含。

---

## 1. 尺度两档

| 档位 | 代码 | 额外可见字段 | 词库分支 |
|---|---|---|---|
| 安全 | `sfw` | — | `wordbank/sfw/*` |
| 全开 | `explicit` | 身体特征、身体尺寸、性器官、敏感点、经验程度 | `wordbank/explicit/*` |

- 切换档位 → 相关字段**直接显示/隐藏**（不置灰，直接不渲染）。
- 隐藏组内的已填值**保留在内存**，切回高档位自动恢复（不丢数据）。
- 导出的 JSON 写入 `scale` 字段，供下游程序判断。
- 原「擦边」档已取消；旧数据里的 `soft` 卡在迁移时并入 `explicit`。

---

## 2. 字段清单（8 组 / 44 字段）

列说明：**控件** = 渲染组件 · **档位** = 最低可见档位 · **来源** = 词库 or 手填 · **依赖** = 联动上游

### G1 基础 `basic`（6）

| ID | 名称 | 控件 | 档位 | 来源 | 依赖 |
|---|---|---|---|---|---|
| `name` | 姓名 | text | sfw | 姓库 + 名库 拼装 | gender |
| `gender` | 性别 | 自由输入 + 六个联动按钮（按钮写 `genderBasis`，不改这里） | sfw | 固定 4 项（骰子池） | — |
| `genderBasis` | 联动性别 | 隐藏字段，按钮写入：男/女/扶她/伪娘/其他/无性别 | sfw | — | — |
| `age` | 年龄 | number 1–200 | sfw | — | — |
| `identity` | 身份 / 职业 | 输入框 + 右侧加号展开全部候选 | sfw | 词库 | age |
| `pronouns` | 代称 | radio（他/她/TA/它/自定义） | sfw | 由 gender 派生 | gender |
| `tagline` | 一句话概括 | text | sfw | 模板拼接 | 全组 |

### G2 外貌与身体 `appearance`（8 + 1 + 4）

| ID | 名称 | 控件 | 档位 | 来源 | 依赖 |
|---|---|---|---|---|---|
| `height` | 身高 cm | slider 120–220 | sfw | — | — |
| `weight` | 体重 kg | number 25–300 | sfw | — | height（算 BMI） |
| `build` | 体型 | radio（瘦削/匀称/健壮/丰满/肌肉/微胖/魁梧） | sfw | 词库 | gender + BMI |
| `hairColor` | 发色 | 色板 + 色名 + **RGB 色盘** | sfw | 色板 + 词库 | — |
| `hairStyle` | 发型 | radio | sfw | 词库 | gender |
| `eyeColor` | 瞳色 | 色板 + 色名 + **RGB 色盘** | sfw | 色板 + 词库 | — |
| `faceTraits` | 面部特征 | multi-tag ≤4 | sfw | 词库 | — |
| `outfit` | 衣着风格 | **表格**：风格 / 备注 | sfw | 词库 | identity |
| `bodyNote` | 身体特征 | **表格**：部位·特征 / 描述 | **explicit** | 词库 | — |
| `size` | 身体尺寸 | **四个滑块**：腰 / 肩 / 胸 / 臀（cm），带国标参考区间与腰臀比 | **explicit** | GB/T 10000-1988 | — |
| `genital` | 性器官 | **表格**：器官 / 描述·状态 两列，一行一条 | **explicit** | **按性别切库**：genitalM / genitalF | gender |
| `sensitive` | 敏感点 | **表格**：部位 / 描述·反应 | **explicit** | 词库 | — |
| `experience` | 经验程度 | radio | **explicit** | 词库 | — |

### G3 性格与内在 `personality`（5）

| ID | 名称 | 控件 | 档位 | 来源 | 依赖 |
|---|---|---|---|---|---|
| `traits` | 核心特质 | multi-tag ≤5 | sfw | 词库 | — |
| `flaws` | 缺陷 | multi-tag ≤3 | sfw | 词库 | — |
| `quirks` | 怪癖 | multi-tag ≤3 | sfw | 词库 | — |
| `values` | 价值观 / 底线 | text | sfw | 模板 | — |
| `innerConflict` | 内在矛盾 | text | sfw | — | traits + flaws |

### G4 语言风格 `speech`（8）— 语C 命门

| ID | 名称 | 控件 | 档位 | 来源 | 依赖 |
|---|---|---|---|---|---|
| `tone` | 语气基调 | radio（温软/冷淡/讥诮/热络/古板/跳脱/慵懒/命令式） | sfw | 词库 | — |
| `honorific` | 敬语程度 | radio（不用/普通/过度礼貌/古语敬称） | sfw | 词库 | — |
| `verbalTic` | 口癖 | text | sfw | 词库 | — |
| `catchphrase` | 标志台词 | text | sfw | — | tone |
| `vocabPref` | 用词偏好 | multi-tag ≤3 | sfw | 词库 | identity |
| `narrationStyle` | 动作描写风格 | radio（简短克制/细腻铺陈/画面感强/第一人称内心戏） | sfw | 词库 | — |
| `sampleLines` | 示范台词 ×3 | 长文本 ×3 | sfw | — | tone + honorific |
| `tabooTopics` | 禁忌 / 雷点 | text | sfw | — | — |

### G5 背景故事 `background`（4）

| ID | 名称 | 控件 | 档位 | 来源 | 依赖 |
|---|---|---|---|---|---|
| `origin` | 出身 | text | sfw | 模板 | age + identity |
| `keyEvents` | 关键经历 | 长文本（可多段） | sfw | — | — |
| `current` | 当前处境 | 长文本 | sfw | — | — |
| `secret` | 秘密 | 长文本 | **soft** | — | — |

### G6 动机与弱点 `drive`（4）

| ID | 名称 | 控件 | 档位 | 来源 | 依赖 |
|---|---|---|---|---|---|
| `desire` | 欲望 / 追求 | text | sfw | — | — |
| `fear` | 恐惧 | text | sfw | — | — |
| `softSpot` | 软肋 | text | sfw | — | — |
| `triggerPoint` | 逆鳞 | text | sfw | — | — |

### G7 技能与爱好 `skill`（3）

| ID | 名称 | 控件 | 档位 | 来源 | 依赖 |
|---|---|---|---|---|---|
| `skills` | 特长 | multi-tag ≤5 | sfw | 词库 | identity |
| `hobbies` | 爱好 | multi-tag ≤5 | sfw | 词库 | — |
| `combat` | 能力 / 战斗设定 | 长文本（可空） | sfw | — | — |

### G8 尺度边界 `nsfw`（3）— 全开档专用

| ID | 名称 | 控件 | 档位 | 来源 | 依赖 |
|---|---|---|---|---|---|
| `nsfwBoundary` | 尺度边界 | 长文本 | **explicit** | — | — |
| `nsfwPrefs` | 偏好倾向 | multi-tag ≤6 | **explicit** | 词库 | — |
| `nsfwHardLimit` | 硬性禁忌 | text | **explicit** | — | — |

### G9 待确认（🔶 你没勾，但语C 通常需要）

| ID | 名称 | 控件 | 档位 | 来源 | 依赖 |
|---|---|---|---|---|---|
| `opening` | 开场白 | 长文本 | sfw | — | 全组 |
| `exampleDialogues` | 示例对话 ×3 | 长文本 ×3 | sfw | — | tone + sampleLines |

---

## 3. 联动规则（声明式，`src/rules/linkage.ts`）

每条规则 = `{ when, target, mode, payload }`，四种模式：

- `filter` — 上游变了，把 target 的候选**收窄**到这一组
- `boost` — 不删候选，只把命中的**加权置顶**（骰子优先抽到）
- `append` — 往候选里**追加**
- `derive` — 直接**算出** target 的值（如 gender → pronouns）

| # | 当 | 影响 | 模式 | 内容 |
|---|---|---|---|---|
| L1 | `gender = 男` | `pronouns` | derive | 他 |
| L2 | `gender = 女` | `pronouns` | derive | 她 |
| L3 | `gender` | `hairStyle` | filter | 男→寸头/短发/背头/长发；女→长发/马尾/双马尾/短发/编发 |
| L4 | `gender` | `build` | filter | 男→健壮/肌肉/魁梧/匀称/瘦削；女→瘦削/匀称/丰满/微胖 |
| L5 | — | — | — | 已废弃（身体尺寸改为多滑块，不再走词库联动） |
| L6 | `age < 18` | `identity` | boost | 学生 / 学徒 / 流浪儿 |
| L7 | `age >= 60` | `identity` | boost | 退休者 / 长老 / 隐士 |
| L8 | `identity` | `outfit` | boost | 医生→白大褂/手术服；军人→作训服/常服；学生→校服… |
| L9 | `identity` | `skills` | append | 按职业注入候选（程序员→爬虫/调试/熬夜） |
| L10 | `identity` | `vocabPref` | boost | 学者→文言/术语；街头→俚语/粗口 |
| L11 | `height + weight` | `build` | derive | BMI<18.5→瘦削；18.5–24→匀称；24–28→微胖；>28→丰满/魁梧 |
| L12 | `tone` | `catchphrase` / `sampleLines` | boost | 语气进入 AI 提示词，并由模板提供候选 |
| L13 | `scale` | 整个字段组 | filter | 见第 1 节显隐矩阵 |

**级联策略**：上游改变时，target **不自动重掷**，只在 target 现有值已不在新候选集中时打一个「⚠ 与当前设置不符」角标，由用户决定要不要重掷。避免填了半天被联动覆盖。

---

## 4. 三个按钮的行为定义

### 🎲 骰子（本地）
- 取「当前联动过滤后的候选集」→ 加权随机 → 填入该字段
- `text` / 长文本字段：用**模板拼接器**随机组合（姓名 = 姓库×名库；出身 = 「[形容词][名词]出身的[身份]」）
- `multi-tag`：随机抽 1–3 个，不重复
- `number/slider`：在字段声明的合理区间内随机
- `color`：从色板随机取一组，同时写入对应色名
- **不联网、不写其他字段**

### ✨ 生成（调 API）
- 构造**最小上下文**：`scale` 指令 + 本组已填字段 + 依赖字段（不是整张卡，省 token）
- 单条 `/chat/completions`，`temperature` 按字段类型给（创意类 0.9，事实类 0.4）
- 流式回填到该字段，可中途打断
- 只写这一栏

### 💡 给点灵感（调 API）
- 同 ✨ 的上下文，但要求模型返回 `JSON 数组，5 条候选，每条 ≤30 字`
- 弹层列出 5 条 → 点一条填入 / 点 ✕ 换一批
- 不让 AI 替你拍板

---

## 5. JSON 数据模型

```json
{
  "schema": 1,
  "id": "uuid-v4",
  "name": "卡片名",
  "scale": "explicit",
  "createdAt": "2026-12-12T22:00:00+08:00",
  "updatedAt": "2026-12-12T22:30:00+08:00",
  "wordbankVersion": 1,
  "fields": {
    "basic":        { "name": "...", "gender": "女", "age": 24, "identity": "..." },
    "appearance":   { "height": 168, "weight": 52, "build": "匀称", "hairColor": { "hex": "#1a1a1a", "label": "墨黑" } },
    "personality":  { "traits": ["冷淡", "固执"] },
    "speech":       { "tone": "讥诮", "sampleLines": ["...", "...", "..."] },
    "background":   { "origin": "...", "keyEvents": ["...", "..."] },
    "drive":        { "desire": "...", "fear": "..." },
    "skill":        { "skills": ["..."], "hobbies": ["..."] },
    "nsfw":         { "nsfwBoundary": "...", "nsfwPrefs": ["..."] }
  },
  "locks": ["basic.name", "appearance.hairColor"]
}
```

- `locks` 记录用户手动填过的字段，✨/补全时跳过。
- 颜色统一存 `{hex, label}` 双子段，避免色名与色值漂移。

---

## 6. 项目结构

```
character-gen/
├─ index.html
├─ package.json                  # vite + react + ts + zustand
├─ vite.config.ts
├─ SPEC.md
└─ src/
   ├─ main.tsx
   ├─ App.tsx                    # 三栏：左=组导航 中=表单 右=预览/导出
   ├─ schema/
   │   ├─ fields.ts              # 44 个字段的声明式定义（唯一真源）
   │   └─ groups.ts              # 8 组元信息 + 档位可见性
   ├─ rules/
   │   └─ linkage.ts             # L1–L13 规则表 + 求值器
   ├─ wordbank/
   │   ├─ index.ts               # 按 scale 选择分支
   │   ├─ sfw/{basic,appearance,personality,speech,background,skill}.ts
   │   ├─ soft/{appearance,background}.ts
   │   └─ explicit/{appearance,nsfw}.ts
   ├─ components/
   │   ├─ GroupPanel.tsx         # 可折叠分组
   │   ├─ widgets/
   │   │   ├─ TextField.tsx  LongTextField.tsx  RadioField.tsx
   │   │   ├─ MultiTagField.tsx  NumberField.tsx  SliderField.tsx
   │   │   ├─ ColorField.tsx  SwitchField.tsx  ComboField.tsx
   │   ├─ FieldShell.tsx         # 统一包一层：标签 + 🎲 + ✨ + 💡 + 锁定状态
   │   ├─ ScaleSwitch.tsx        # 三档切换
   │   ├─ CardList.tsx           # 卡片库
   │   ├─ Preview.tsx            # 渲染成可读文本预览
   │   └─ Settings.tsx           # base_url / api_key / model / temperature
   ├─ store/
   │   └─ useCardStore.ts        # zustand + persist → localStorage
   ├─ api/
   │   └─ llm.ts                 # OpenAI 兼容 /chat/completions，流式
   ├─ engine/
   │   ├─ dice.ts                # 加权随机 + 模板拼接器
   │   └─ prompt.ts              # 单字段提示词构造 + scale 注入
   └─ export/
       └─ toJson.ts              # 导出/导入/批量备份
```

---

## 7. 已定稿的决策

1. **G9 开场白 / 示例对话**：不做，保持 44 字段的原始规划。
2. **姓名骰子命名体系**：中文与西式两套都内置，设置里可切；数据全部来自公开统计，不自行编造（来源见 `src/wordbank/names-*.ts` 文件头）。
3. **第一版范围**：先做 G1–G4（基础/外貌/性格/语言）共 31 字段，把表单引擎、词库、联动、三按钮、存储、导出跑通，再按本文档补齐 G5–G8。
4. **尺度三档**：只控制字段显隐，不切词库。
