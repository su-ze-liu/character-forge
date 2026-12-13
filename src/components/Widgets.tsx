import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { CardColor, FieldDef, TableRow } from '../types';
import { COLOR_PALETTE } from '../wordbank';
import { bodyGender, type GenderBasis } from '../engine/gender';
import SuggestInput from './SuggestInput';

export interface WidgetProps {
  field: FieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
  options: string[];
  /** 快捷按钮：写到另一个字段，且每项带一行说明 */
  chips?: {
    options: string[];
    value: string;
    onChange: (v: string) => void;
    info?: Record<string, string>;
  };
  /** 当前联动性别基准，多滑块用来挑参考区间 */
  basis?: GenderBasis;
}

const asText = (v: unknown): string => (v === undefined || v === null ? '' : String(v));

/* ---------- 颜色工具 ---------- */
const clamp255 = (n: number) => Math.max(0, Math.min(255, Math.round(n)));

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const int = parseInt(m[1], 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => clamp255(n).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function rgbToHsv(r: number, g: number, b: number) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const hp = (h % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let rgb: [number, number, number];
  if (hp < 1) rgb = [c, x, 0];
  else if (hp < 2) rgb = [x, c, 0];
  else if (hp < 3) rgb = [0, c, x];
  else if (hp < 4) rgb = [0, x, c];
  else if (hp < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  const m = v - c;
  return [
    Math.round((rgb[0] + m) * 255),
    Math.round((rgb[1] + m) * 255),
    Math.round((rgb[2] + m) * 255),
  ];
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/**
 * PS 式取色：左边饱和度/明度方块 + 右边竖向色相条，都可以直接点、可以直接拖。
 * 灰色（s=0）时保留原色相，避免拖到角落再拖出来色相归零。
 */
function HsvPicker({ hex, onChange }: { hex: string; onChange: (hex: string) => void }) {
  const [hsv, setHsv] = useState(() => {
    const [r, g, b] = hexToRgb(hex);
    return rgbToHsv(r, g, b);
  });
  const hsvRef = useRef(hsv);
  hsvRef.current = hsv;
  const lastEmit = useRef(hex.toLowerCase());

  useEffect(() => {
    const low = hex.toLowerCase();
    if (low === lastEmit.current) return;
    lastEmit.current = low;
    const [r, g, b] = hexToRgb(hex);
    const next = rgbToHsv(r, g, b);
    if (next.s === 0) next.h = hsvRef.current.h;
    setHsv(next);
  }, [hex]);

  const emit = (patch: Partial<{ h: number; s: number; v: number }>) => {
    const cur = hsvRef.current;
    const next = { h: patch.h ?? cur.h, s: patch.s ?? cur.s, v: patch.v ?? cur.v };
    setHsv(next);
    const [r, g, b] = hsvToRgb(next.h, next.s, next.v);
    const out = rgbToHex(r, g, b);
    lastEmit.current = out.toLowerCase();
    onChange(out);
  };

  const drag = (
    e: ReactPointerEvent<HTMLDivElement>,
    handler: (clientX: number, clientY: number, rect: DOMRect) => void
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    handler(e.clientX, e.clientY, rect);
    const move = (ev: PointerEvent) => handler(ev.clientX, ev.clientY, rect);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const { h, s, v } = hsv;

  return (
    <div className="ps-picker">
      <div
        className="ps-sv"
        style={{
          background: `linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, hsl(${h}, 100%, 50%))`,
        }}
        onPointerDown={(e) =>
          drag(e, (x, y, rect) => {
            emit({
              s: clamp01((x - rect.left) / rect.width),
              v: 1 - clamp01((y - rect.top) / rect.height),
            });
          })
        }
      >
        <span
          className="ps-handle"
          style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: hex }}
        />
      </div>
      <div
        className="ps-hue"
        onPointerDown={(e) =>
          drag(e, (_x, y, rect) => {
            emit({ h: clamp01((y - rect.top) / rect.height) * 360 });
          })
        }
      >
        <span className="ps-hue-handle" style={{ top: `${(h / 360) * 100}%` }} />
      </div>
    </div>
  );
}

export function TextWidget({ field, value, onChange }: WidgetProps) {
  return (
    <input
      className="w-input"
      value={asText(value)}
      placeholder={field.placeholder ?? ''}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function LongTextWidget({ field, value, onChange }: WidgetProps) {
  return (
    <textarea
      className="w-textarea"
      rows={field.verbose ? 5 : 3}
      value={asText(value)}
      placeholder={field.placeholder ?? ''}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function LinesWidget({ field, value, onChange }: WidgetProps) {
  const count = field.lineCount ?? 3;
  const arr = Array.isArray(value) ? [...(value as string[])] : [];
  const rows = Array.from({ length: count }, (_, i) => arr[i] ?? '');
  return (
    <div className="w-lines">
      {rows.map((line, i) => (
        <div className="w-line" key={i}>
          <span className="w-line-no">{i + 1}</span>
          <textarea
            className="w-textarea"
            rows={2}
            value={line}
            placeholder={field.linePlaceholder ?? ''}
            onChange={(e) => {
              const next = [...rows];
              next[i] = e.target.value;
              onChange(next.filter((x) => x !== undefined));
            }}
          />
        </div>
      ))}
    </div>
  );
}

export function RadioWidget({ field, value, onChange, options }: WidgetProps) {
  const [custom, setCustom] = useState('');
  const current = asText(value);
  const isCustomValue = current !== '' && !options.includes(current);

  return (
    <div className="w-radio-wrap">
      <div className="w-pills">
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            className={`pill${current === opt ? ' is-active' : ''}`}
            onClick={() => onChange(current === opt ? '' : opt)}
          >
            {opt}
          </button>
        ))}
        {isCustomValue && (
          <button type="button" className="pill is-active pill-custom" onClick={() => onChange(current)}>
            {current}
          </button>
        )}
      </div>
      {field.allowCustom && (
        <div className="w-custom">
          <input
            className="w-input w-input-sm"
            value={custom}
            placeholder="自定义…"
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && custom.trim()) {
                onChange(custom.trim());
                setCustom('');
              }
            }}
          />
          <button
            type="button"
            className="btn-mini"
            onClick={() => {
              if (custom.trim()) {
                onChange(custom.trim());
                setCustom('');
              }
            }}
          >
            用这个
          </button>
        </div>
      )}
    </div>
  );
}

export function ComboWidget({ field, value, onChange, options }: WidgetProps) {
  const current = asText(value);
  const top = options.slice(0, 12);

  return (
    <div className="w-combo">
      <SuggestInput
        className="w-input"
        value={current}
        options={options}
        placeholder={field.placeholder ?? '从词库选，或自己输入'}
        onChange={(v) => onChange(v)}
      />
      <div className="w-pills w-pills-tight">
        {top.map((opt) => (
          <button
            key={opt}
            type="button"
            className={`pill pill-sm${current === opt ? ' is-active' : ''}`}
            onClick={() => onChange(current === opt ? '' : opt)}
          >
            {opt}
          </button>
        ))}
        {options.length > top.length && <span className="pill-more">+{options.length - top.length}</span>}
      </div>
    </div>
  );
}

export function MultiTagWidget({ field, value, onChange, options }: WidgetProps) {
  const [filter, setFilter] = useState('');
  const selected = Array.isArray(value) ? (value as string[]) : [];
  const max = field.maxTags ?? 5;

  const shown = useMemo(() => {
    const q = filter.trim();
    if (!q) return options.slice(0, 30);
    return options.filter((o) => o.includes(q)).slice(0, 30);
  }, [filter, options]);

  const toggle = (opt: string) => {
    if (selected.includes(opt)) {
      onChange(selected.filter((s) => s !== opt));
    } else if (selected.length < max) {
      onChange([...selected, opt]);
    }
  };

  return (
    <div className="w-multi">
      {selected.length > 0 && (
        <div className="w-pills">
          {selected.map((s) => (
            <button key={s} type="button" className="pill is-active" onClick={() => toggle(s)}>
              {s} <span className="pill-x">×</span>
            </button>
          ))}
        </div>
      )}
      <input
        className="w-input w-input-sm"
        value={filter}
        placeholder={`筛选或直接选择（最多 ${max} 个，已选 ${selected.length}）`}
        onChange={(e) => setFilter(e.target.value)}
      />
      <div className="w-pills w-pills-scroll">
        {shown.map((opt) => {
          const on = selected.includes(opt);
          const disabled = !on && selected.length >= max;
          return (
            <button
              key={opt}
              type="button"
              disabled={disabled}
              className={`pill pill-sm${on ? ' is-active' : ''}`}
              onClick={() => toggle(opt)}
            >
              {opt}
            </button>
          );
        })}
        {shown.length === 0 && <span className="muted">没有匹配的候选</span>}
      </div>
    </div>
  );
}

export function NumberWidget({ field, value, onChange }: WidgetProps) {
  const v = value === undefined || value === null || value === '' ? '' : Number(value);
  return (
    <div className="w-number">
      <input
        className="w-input w-input-num"
        type="number"
        min={field.min}
        max={field.max}
        value={v === '' ? '' : v}
        placeholder="—"
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') return onChange(undefined);
          const n = Number(raw);
          onChange(Number.isFinite(n) ? n : undefined);
        }}
      />
      {field.unit && <span className="w-unit">{field.unit}</span>}
    </div>
  );
}

export function SliderWidget({ field, value, onChange }: WidgetProps) {
  const min = field.min ?? 0;
  const max = field.max ?? 100;
  const v = typeof value === 'number' ? value : value ? Number(value) : Math.round((min + max) / 2);
  return (
    <div className="w-slider">
      <input
        type="range"
        min={min}
        max={max}
        step={field.step ?? 1}
        value={v}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="w-slider-val">
        {v}
        {field.unit ? ` ${field.unit}` : ''}
      </span>
    </div>
  );
}

export function ColorWidget({ field, value, onChange }: WidgetProps) {
  const v = (value && typeof value === 'object' && 'hex' in (value as CardColor)
    ? (value as CardColor)
    : undefined) ?? { hex: '#1c1c1e', label: '墨黑' };
  const rgb = hexToRgb(v.hex);

  return (
    <div className="w-color">
      <div className="w-swatches">
        {COLOR_PALETTE.map((c) => (
          <button
            key={c.hex}
            type="button"
            title={c.label}
            className={`swatch${v.hex === c.hex ? ' is-active' : ''}`}
            style={{ background: c.hex }}
            onClick={() => onChange(c)}
          />
        ))}
      </div>

      <HsvPicker hex={v.hex} onChange={(hex) => onChange({ hex, label: v.label })} />

      <div className="w-color-meta">
        <input
          className="w-input w-input-sm"
          value={v.label}
          placeholder="色名"
          onChange={(e) => onChange({ hex: v.hex, label: e.target.value })}
        />
        <span className="w-unit">{v.hex.toUpperCase()}</span>
      </div>

      <div className="ps-rgb">
        {(['R', 'G', 'B'] as const).map((ch, i) => (
          <label key={ch} className="ps-rgb-cell">
            <span className={`rgb-ch rgb-${ch.toLowerCase()}`}>{ch}</span>
            <input
              type="number"
              min={0}
              max={255}
              value={rgb[i]}
              onChange={(e) => {
                const next: [number, number, number] = [...rgb] as [number, number, number];
                next[i] = Math.max(0, Math.min(255, Number(e.target.value) || 0));
                onChange({ hex: rgbToHex(next[0], next[1], next[2]), label: v.label });
              }}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

export function SwitchWidget({ field, value, onChange }: WidgetProps) {
  return (
    <label className="w-switch">
      <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
      <span>{field.placeholder ?? '开 / 关'}</span>
    </label>
  );
}

export function DateWidget({ field, value, onChange }: WidgetProps) {
  return (
    <input
      className="w-input w-date"
      type="date"
      value={asText(value)}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

/** 表格型字段：一行一条记录，可增行删行 */
export function TableWidget({ field, value, onChange, options }: WidgetProps) {
  const columns = field.table ?? [{ key: 'name', label: '内容' }];
  const firstKey = columns[0]?.key ?? 'name';

  // 兼容旧数据：字符串或字符串数组都当成整行第一列显示。
  // 注意不要在这里丢掉"整行都为空"的行——用户刚点「+ 加一行」加出来的就是空行，
  // 一过滤就变成点了没反应。空行在导出时再清理（见 export/toJson.ts）。
  const raw = typeof value === 'string' ? [value] : Array.isArray(value) ? (value as unknown[]) : [];
  const rows: TableRow[] = raw
    .filter((r) => r !== undefined && r !== null)
    .map((r) => (typeof r === 'string' ? { [firstKey]: r } : ((r ?? {}) as TableRow)));
  const listId = `tbl-${field.path.replace(/\./g, '-')}`;

  const update = (index: number, key: string, next: string) => {
    const copy = rows.map((r) => ({ ...r }));
    copy[index] = { ...copy[index], [key]: next };
    onChange(copy);
  };

  const remove = (index: number) => onChange(rows.filter((_, i) => i !== index));

  const add = () => {
    const blank: TableRow = {};
    for (const c of columns) blank[c.key] = '';
    onChange([...rows, blank]);
  };
  return (
    <div className="w-table-wrap">
      <table className="w-table">
        <thead>
          <tr>
            <th className="w-table-no">#</th>
            {columns.map((c) => (
              <th key={c.key} style={c.width ? { width: c.width } : undefined}>
                {c.label}
              </th>
            ))}
            <th className="w-table-act" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <td className="w-table-no">{i + 1}</td>
              {columns.map((c) => (
                <td key={c.key}>
                  {c.fromBank ? (
                    <SuggestInput
                      className="w-input w-input-sm"
                      value={row[c.key] ?? ''}
                      options={options}
                      placeholder={c.placeholder ?? ''}
                      onChange={(v) => update(i, c.key, v)}
                    />
                  ) : (
                    <input
                      className="w-input w-input-sm"
                      value={row[c.key] ?? ''}
                      placeholder={c.placeholder ?? ''}
                      onChange={(e) => update(i, c.key, e.target.value)}
                    />
                  )}
                </td>
              ))}
              <td className="w-table-act">
                <button className="fab fab-ghost fab-danger" title="删掉这一行" onClick={() => remove(i)}>
                  ×
                </button>
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td className="w-table-empty" colSpan={columns.length + 2}>
                还没有条目。点下面的「+ 加一行」，或直接点 🎲。
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {columns.some((c) => c.fromBank) && options.length === 0 && (
        <p className="muted">这个词库是空的</p>
      )}
      <button className="btn-mini w-table-add" onClick={add}>
        + 加一行
      </button>
    </div>
  );
}

/** 自由输入 + 下方一排快捷按钮（按钮写在另一个字段上，带说明） */
export function TextChoiceWidget({ field, value, onChange, chips }: WidgetProps) {
  const current = asText(value);
  const quick = chips?.options ?? [];

  return (
    <div className="w-textchoice">
      <input
        className="w-input"
        value={current}
        placeholder={field.placeholder ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
      {quick.length > 0 && (
        <div className="w-pills">
          {quick.map((opt) => (
            <button
              key={opt}
              type="button"
              className={`pill${chips?.value === opt ? ' is-active' : ''}`}
              onClick={() => chips?.onChange(chips?.value === opt ? '' : opt)}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
      {chips?.value && chips.info?.[chips.value] && (
        <div className="chip-info">
          <b>{chips.value}</b> · {chips.info[chips.value]}
        </div>
      )}
    </div>
  );
}

/** 输入框 + 右侧加号，点开铺出全部候选 */
export function ExpandPickWidget({ field, value, onChange, options }: WidgetProps) {
  const [open, setOpen] = useState(false);
  const current = asText(value);

  return (
    <div className="w-expandpick">
      <div className="w-expandpick-row">
        <input
          className="w-input"
          value={current}
          placeholder={field.placeholder ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className={`expandbtn${open ? ' is-open' : ''}`}
          title={open ? '收起' : `展开全部 ${options.length} 项`}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? '−' : '+'}
        </button>
      </div>
      {open && (
        <div className="w-pickpanel">
          {options.map((opt) => (
            <button
              key={opt}
              type="button"
              className={`pill pill-sm${current === opt ? ' is-active' : ''}`}
              onClick={() => {
                onChange(opt);
                setOpen(false);
              }}
            >
              {opt}
            </button>
          ))}
          {options.length === 0 && <span className="muted">这个词库是空的</span>}
        </div>
      )}
    </div>
  );
}

/** 多个带标签的滑块，值存成一个对象；带参考百分位与腰臀比评价 */
export function MultiSliderWidget({ field, value, onChange, basis }: WidgetProps) {
  const ranges = field.ranges ?? [];
  const v =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, number>)
      : {};
  // 显示值：没填过的项先落在区间中点；首次拖动时把四项目前的显示值一起落库，
  // 免得"界面显示 95cm、导出里却没有"这种对不上。
  const shown: Record<string, number> = {};
  for (const r of ranges) {
    shown[r.key] = typeof v[r.key] === 'number' ? v[r.key] : Math.round((r.min + r.max) / 2);
  }

  const body = bodyGender(basis ?? '');

  const bandOf = (r: (typeof ranges)[number], val: number) => {
    if (!r.ref) return null;
    const ref = body === '女' ? r.ref.female : body === '男' ? r.ref.male : null;
    if (!ref) return null;
    const [p5, p50, p95] = ref;
    const tone = val < p5 ? 'low' : val > p95 ? 'high' : 'mid';
    const label = val < p5 ? '偏小' : val > p95 ? '偏大' : val < p50 ? '中等偏小' : '中等偏大';
    return { label, tone, hint: `国标 P5–P95 ${p5}–${p95}${r.unit ?? ''} · 中位 ${p50}${r.unit ?? ''}` };
  };

  const waist = shown['waist'];
  const hip = shown['hip'];
  const whr = waist && hip ? waist / hip : null;
  const readout = whr === null ? null : describeWhr(whr, body);

  return (
    <div className="w-multislider">
      {ranges.map((r) => {
        const cur = shown[r.key];
        const touched = typeof v[r.key] === 'number';
        const band = bandOf(r, cur);
        return (
          <div className="ms-item" key={r.key}>
            <div className="ms-row">
              <span className="ms-label">{r.label}</span>
              <input
                type="range"
                min={r.min}
                max={r.max}
                step={r.step ?? 1}
                value={cur}
                onChange={(e) => onChange({ ...shown, [r.key]: Number(e.target.value) })}
              />
              <span className={`ms-val${touched ? '' : ' is-unset'}`}>
                {cur}
                {r.unit ?? ''}
              </span>
            </div>
            <div className="ms-meta">
              {r.desc && <span className="ms-desc">{r.desc}</span>}
              {band && <span className={`ms-band tone-${band.tone}`}>{band.label}</span>}
              {band && <span className="ms-ref">{band.hint}</span>}
            </div>
          </div>
        );
      })}

      {readout && (
        <div className="ms-whr">
          <div className="whr-top">
            <span className="whr-name">腰臀比</span>
            <b className="whr-num">{readout.value}</b>
            <span className={`whr-tag tone-${readout.riskTone}`}>{readout.shape}</span>
            <span className={`whr-tag tone-${readout.riskTone}`}>{readout.risk}</span>
          </div>
          <p className="whr-desc">{readout.desc}</p>
          <p className="whr-ref">{readout.ref}</p>
        </div>
      )}
    </div>
  );
}

interface WhrReadout {
  value: string;
  shape: string;
  risk: string;
  riskTone: 'low' | 'mid' | 'high';
  desc: string;
  ref: string;
}

/**
 * 腰臀比的判读。
 * 风险分级依据 WHO《腰围与腰臀比》报告：男性 ≥0.90、女性 ≥0.85 为风险显著增加，
 * 女性 0.85–0.89 为风险增加。形态描述说的是脂肪往哪边堆（梨形＝偏臀腿，苹果形＝偏腹腔）。
 */
function describeWhr(ratio: number, body: '男' | '女' | '其他'): WhrReadout {
  const isFemale = body === '女';
  const value = ratio.toFixed(2);

  let shape: string;
  let desc: string;

  if (isFemale) {
    if (ratio < 0.7) {
      shape = '下身主导';
      desc = '腰明显细于臀，脂肪高度集中在下身，是很典型的梨形比例。';
    } else if (ratio < 0.75) {
      shape = '偏下身';
      desc = '腰细于臀，腰臀落差明显，梨形倾向。';
    } else if (ratio < 0.8) {
      shape = '接近均衡';
      desc = '腰仍细于臀，但落差不大，脂肪分布较均匀。';
    } else if (ratio < 0.85) {
      shape = '上下均衡';
      desc = '腰臀尺寸接近，脂肪上下分布大致持平。';
    } else if (ratio < 0.9) {
      shape = '腹部偏重';
      desc = '腰部已接近臀部，脂肪开始向上腹集中。';
    } else {
      shape = '腹部主导';
      desc = '腰围接近或超过臀围，脂肪主要堆在腹腔，即所谓苹果形。';
    }
  } else {
    if (ratio < 0.8) {
      shape = '偏下身';
      desc = '腰明显细于臀，臀部脂肪占比偏高，男性里较少见。';
    } else if (ratio < 0.85) {
      shape = '略偏下身';
      desc = '腰细于臀，仍在偏下身的一侧。';
    } else if (ratio < 0.9) {
      shape = '上下均衡';
      desc = '腰臀尺寸接近，是成年男性最常见的比例。';
    } else if (ratio < 0.95) {
      shape = '腹部偏重';
      desc = '腰部已接近臀部，脂肪开始向上腹集中。';
    } else {
      shape = '腹部主导';
      desc = '腰围接近或超过臀围，脂肪主要堆在腹腔，即所谓苹果形。';
    }
  }

  // WHO 分级
  let risk: string;
  let riskTone: 'low' | 'mid' | 'high';
  if (isFemale) {
    if (ratio < 0.85) {
      risk = '低风险';
      riskTone = 'low';
    } else if (ratio < 0.9) {
      risk = '风险增加';
      riskTone = 'mid';
    } else {
      risk = '风险显著增加';
      riskTone = 'high';
    }
  } else {
    if (ratio < 0.9) {
      risk = '低风险';
      riskTone = 'low';
    } else if (ratio < 1) {
      risk = '风险显著增加';
      riskTone = 'mid';
    } else {
      risk = '风险极高';
      riskTone = 'high';
    }
  }

  const ref = isFemale
    ? 'WHO 界值：女性 <0.85 低风险，0.85–0.89 风险增加，≥0.90 显著增加'
    : 'WHO 界值：男性 <0.90 低风险，0.90–0.99 显著增加，≥1.00 极高';

  return { value, shape, risk, riskTone, desc, ref };
}

export const WIDGETS = {
  text: TextWidget,
  longtext: LongTextWidget,
  lines: LinesWidget,
  radio: RadioWidget,
  combo: ComboWidget,
  multitag: MultiTagWidget,
  number: NumberWidget,
  slider: SliderWidget,
  color: ColorWidget,
  switch: SwitchWidget,
  table: TableWidget,
  textchoice: TextChoiceWidget,
  expandpick: ExpandPickWidget,
  multislider: MultiSliderWidget,
  date: DateWidget,
} as const;
