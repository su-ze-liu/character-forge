import { useState } from 'react';
import type { GroupDef } from '../types';
import { SCALE_ORDER } from '../types';
import { FIELDS_BY_GROUP } from '../schema/fields';
import { useCurrentCard, useStore } from '../store/useCardStore';
import { isEmptyValue } from '../engine/format';
import FieldShell from './FieldShell';

interface Props {
  group: GroupDef;
  /** 分页模式：这一组独占一页，不需要折叠 */
  flat?: boolean;
}

export default function GroupPanel({ group, flat = false }: Props) {
  const [open, setOpen] = useState(true);
  const scale = useStore((s) => s.scale);
  const card = useCurrentCard();

  const all = (FIELDS_BY_GROUP[group.id] ?? []).filter((f) => !f.hidden);
  const rank = SCALE_ORDER[scale];
  const visible = all.filter((f) => SCALE_ORDER[f.minScale] <= rank);
  const hidden = all.length - visible.length;

  const filled = visible.filter((f) => !isEmptyValue(card.values[f.path])).length;
  const expanded = flat || open;

  return (
    <section className={`group${flat ? ' group-flat' : ''}`} id={`group-${group.id}`}>
      {flat ? (
        <div className="group-head group-head-flat">
          <span className="group-icon">{group.icon}</span>
          <span className="group-title">{group.label}</span>
          <span className="group-meta">
            {filled}/{visible.length}
            {hidden > 0 && <em className="group-hidden"> · 隐藏 {hidden}</em>}
          </span>
        </div>
      ) : (
        <button className="group-head" onClick={() => setOpen((o) => !o)}>
          <span className="group-icon">{group.icon}</span>
          <span className="group-title">{group.label}</span>
          <span className="group-meta">
            {filled}/{visible.length}
            {hidden > 0 && <em className="group-hidden"> · 隐藏 {hidden}</em>}
          </span>
          <span className="group-caret">{open ? '▾' : '▸'}</span>
        </button>
      )}

      {expanded && (
        <div className="group-body">
          {visible.map((f) => (
            <FieldShell key={f.path} field={f} />
          ))}
          {hidden > 0 && (
            <p className="group-note">
              🚫 还有 {hidden} 个字段在当前尺度下隐藏（把左上角档位切到「擦边 / 全开」可见）。已填的值不会丢。
            </p>
          )}
        </div>
      )}
    </section>
  );
}
