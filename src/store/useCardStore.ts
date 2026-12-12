import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Card, CardValues, LlmConfig, Scale } from '../types';
import { SCALE_ORDER } from '../types';
import { FIELD_MAP, FIELDS } from '../schema/fields';
import { autoDerive, resolveOptions } from '../rules/linkage';
import { optionsForField, type BankOverrides } from '../wordbank';
import { rollField, type NameSystem } from '../engine/dice';
import { isEmptyValue } from '../engine/format';

const now = () => new Date().toISOString();

export const newCard = (scale: Scale = 'sfw'): Card => ({
  id: crypto.randomUUID(),
  title: '',
  scale,
  createdAt: now(),
  updatedAt: now(),
  values: {},
  locks: [],
});

export const DEFAULT_LLM: LlmConfig = {
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.9,
};

/** 把派生值写进未锁定的字段 */
function applyDerive(card: Card, overrides: BankOverrides): Card {
  const resolve = (path: string): string[] => {
    const f = FIELD_MAP[path];
    return resolveOptions(path, card.values, () =>
      optionsForField(f, card.values, overrides)
    );
  };
  const derived = autoDerive(card.values, resolve);
  let values = card.values;
  let changed = false;
  for (const [path, value] of Object.entries(derived)) {
    if (card.locks.includes(path)) continue;
    if (values[path] === value) continue;
    if (!changed) {
      values = { ...values };
      changed = true;
    }
    values[path] = value;
  }
  return changed ? { ...card, values, updatedAt: now() } : card;
}

interface StoreState {
  cards: Card[];
  currentId: string;
  scale: Scale;
  nameSystem: NameSystem;
  llm: LlmConfig;
  bankOverrides: BankOverrides;

  createCard: (copyFrom?: Card) => void;
  deleteCard: (id: string) => void;
  selectCard: (id: string) => void;
  setValue: (path: string, value: unknown) => void;
  clearField: (path: string) => void;
  setScale: (scale: Scale) => void;
  setNameSystem: (s: NameSystem) => void;
  setLlm: (llm: Partial<LlmConfig>) => void;
  setBankOverride: (key: string, values: string[]) => void;
  resetBank: (key: string) => void;
  importCard: (card: Card) => void;
  rollEmpty: () => void;
  toggleLock: (key: string) => void;
}

const firstCard = newCard('sfw');

export const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      cards: [firstCard],
      currentId: firstCard.id,
      scale: 'sfw',
      nameSystem: 'zh',
      llm: DEFAULT_LLM,
      bankOverrides: {},

      createCard: (copyFrom) =>
        set((s) => {
          const base = newCard(s.scale);
          const card: Card = copyFrom
            ? { ...base, values: { ...copyFrom.values }, locks: [...copyFrom.locks], scale: copyFrom.scale }
            : base;
          return { cards: [card, ...s.cards], currentId: card.id };
        }),

      deleteCard: (id) =>
        set((s) => {
          const rest = s.cards.filter((c) => c.id !== id);
          const cards = rest.length ? rest : [newCard(s.scale)];
          return { cards, currentId: cards[0].id };
        }),

      selectCard: (id) => set({ currentId: id }),

      setValue: (path, value) =>
        set((s) => {
          const cards = s.cards.map((c) => {
            if (c.id !== s.currentId) return c;
            const values: CardValues = { ...c.values, [path]: value };
            const locks = c.locks.includes(path) ? c.locks : [...c.locks, path];
            const next: Card = { ...c, values, locks, updatedAt: now() };
            return applyDerive(next, s.bankOverrides);
          });
          return { cards };
        }),

      clearField: (path) =>
        set((s) => {
          const cards = s.cards.map((c) => {
            if (c.id !== s.currentId) return c;
            const values = { ...c.values };
            delete values[path];
            const locks = c.locks.filter((l) => l !== path);
            return applyDerive({ ...c, values, locks, updatedAt: now() }, s.bankOverrides);
          });
          return { cards };
        }),

      setScale: (scale) =>
        set((s) => ({
          scale,
          cards: s.cards.map((c) => (c.id === s.currentId ? { ...c, scale, updatedAt: now() } : c)),
        })),

      setNameSystem: (nameSystem) => set({ nameSystem }),

      setLlm: (llm) => set((s) => ({ llm: { ...s.llm, ...llm } })),

      setBankOverride: (key, values) =>
        set((s) => ({ bankOverrides: { ...s.bankOverrides, [key]: values } })),

      resetBank: (key) =>
        set((s) => {
          const next = { ...s.bankOverrides };
          delete next[key];
          return { bankOverrides: next };
        }),

      importCard: (card) =>
        set((s) => {
          const next: Card = { ...card, id: crypto.randomUUID(), updatedAt: now() };
          return { cards: [next, ...s.cards], currentId: next.id };
        }),

      /** 只切锁，不动值（姓/名分开锁用的就是它） */
      toggleLock: (key) =>
        set((s) => ({
          cards: s.cards.map((c) => {
            if (c.id !== s.currentId) return c;
            const has = c.locks.includes(key);
            return {
              ...c,
              locks: has ? c.locks.filter((l) => l !== key) : [...c.locks, key],
              updatedAt: now(),
            };
          }),
        })),

      /** 🎲 随机填空：只填当前尺度下还空着的字段，已有值一个都不动 */
      rollEmpty: () => {
        const { scale, nameSystem } = get();
        const rank = SCALE_ORDER[scale];
        // 先定性别/年龄/身高体重，后面的联动与姓名才拿得到正确上下文
        const anchor = ['basic.gender', 'basic.age', 'appearance.height', 'appearance.weight'];
        const anchors = anchor.map((p) => FIELD_MAP[p]).filter(Boolean);
        const rest = FIELDS.filter(
          (f) => f.dice && f.dice !== 'none' && !anchor.includes(f.path)
        );
        for (const f of [...anchors, ...rest]) {
          if (SCALE_ORDER[f.minScale] > rank) continue;
          const card = get().cards.find((c) => c.id === get().currentId);
          if (!card) break;
          const cur = card.values[f.path];
          if (!isEmptyValue(cur)) continue;

          const f2 = FIELD_MAP[f.path] ?? f;
          const opts = resolveOptions(f2.path, card.values, () =>
            optionsForField(f2, card.values, get().bankOverrides)
          );
          const v = rollField(f2, card.values, () => opts, nameSystem);
          if (v !== undefined) get().setValue(f2.path, v);
        }
      },
    }),
    {
      name: 'character-forge-v1',
      version: 5,
      /**
       * v1 → v2：appearance.genital 从「标签数组」改成「表格行」；删掉并入表格的 genitalNote
       * v2 → v3：outfit / bodyNote / sensitive 改成表格行；bust 换成 size 多滑块
       * v3 → v4：取消「擦边」档，soft 卡并入 explicit
       * v4 → v5：疾病与创伤从 personality 挪到 appearance
       */
      migrate: (persisted: unknown, fromVersion: number) => {
        const s = persisted as { cards?: Card[] } & Record<string, unknown>;
        if (!s || !Array.isArray(s.cards)) return persisted as never;

        const toRows = (raw: unknown): CardValues[string] | undefined => {
          if (typeof raw === 'string') {
            const t = raw.trim();
            return t ? [{ name: t, note: '' }] : undefined;
          }
          if (Array.isArray(raw)) {
            const rows = raw
              .map((x) => (typeof x === 'string' ? { name: x, note: '' } : x))
              .filter((x) => x && typeof x === 'object');
            return rows.length ? rows : undefined;
          }
          return undefined;
        };

        s.cards = s.cards.map((c) => {
          const values: CardValues = { ...(c.values ?? {}) };

          if (fromVersion < 2) {
            const g = values['appearance.genital'];
            if (Array.isArray(g)) values['appearance.genital'] = toRows(g);
            if ('appearance.genitalNote' in values) delete values['appearance.genitalNote'];
          }

          if (fromVersion < 3) {
            for (const key of ['appearance.outfit', 'appearance.bodyNote', 'appearance.sensitive']) {
              const converted = toRows(values[key]);
              if (converted !== undefined) values[key] = converted;
            }
            // 旧的身体尺寸是文字标签，新的 size 是多滑块，语义对不上，只能丢弃
            if ('appearance.bust' in values) delete values['appearance.bust'];
          }

          // v4：取消「擦边」档，原来的 soft 卡并入全开
          if ((c.scale as string) === 'soft') {
            (c as Card).scale = 'explicit';
          }

          // v5：疾病与创伤从「性格与内在」挪到「外貌与身体」
          if ('personality.ailment' in values) {
            const moved = values['personality.ailment'];
            delete values['personality.ailment'];
            if (values['appearance.ailment'] === undefined) values['appearance.ailment'] = moved;
          }

          return { ...c, values };
        });
        return s as never;
      },
    }
  )
);

/* ---------- 便捷选择器 ---------- */

export function useCurrentCard(): Card {
  return useStore((s) => s.cards.find((c) => c.id === s.currentId) ?? s.cards[0]);
}

export function useOptions() {
  const card = useCurrentCard();
  const overrides = useStore((s) => s.bankOverrides);

  return (path: string): string[] => {
    const f = FIELD_MAP[path];
    if (!f) return [];
    return resolveOptions(path, card.values, () =>
      optionsForField(f, card.values, overrides)
    );
  };
}
