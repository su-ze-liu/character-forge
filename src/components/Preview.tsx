import { useState } from 'react';
import { useCurrentCard, useStore } from '../store/useCardStore';
import { GROUPS } from '../schema/groups';
import { FIELDS_BY_GROUP } from '../schema/fields';
import { SCALE_ORDER } from '../types';
import type { FieldDef } from '../types';
import { cardToJson, cardTitle, download, safeFilename } from '../export/toJson';
import { formatValue, isEmptyValue } from '../engine/format';

const fmt = (v: unknown, field?: FieldDef): string => formatValue(v, { field, withHex: true });

const SCALE_LABEL = { sfw: '安全', explicit: '全开' } as const;

export default function Preview() {
  const card = useCurrentCard();
  const scale = useStore((s) => s.scale);
  const deleteCard = useStore((s) => s.deleteCard);
  const createCard = useStore((s) => s.createCard);
  const clearDraft = useStore((s) => s.clearField);
  const [copied, setCopied] = useState('');

  const rank = SCALE_ORDER[scale];
  const title = cardTitle(card);

  const sections = GROUPS.map((g) => {
    const fields = (FIELDS_BY_GROUP[g.id] ?? []).filter(
      (f) => SCALE_ORDER[f.minScale] <= rank && fmt(card.values[f.path], f) !== ''
    );
    return { group: g, fields };
  }).filter((s) => s.fields.length > 0);

  const filledCount = sections.reduce((n, s) => n + s.fields.length, 0);

  const exportJson = () => {
    download(`${safeFilename(title)}.json`, cardToJson(card));
  };

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(cardToJson(card));
      setCopied('已复制');
      setTimeout(() => setCopied(''), 1800);
    } catch {
      setCopied('复制失败，请用导出');
      setTimeout(() => setCopied(''), 2200);
    }
  };

  return (
    <div className="preview">
      <div className="preview-head">
        <div>
          <div className="preview-title">{title}</div>
          <div className="preview-sub">
            <span className={`badge badge-${card.scale}`}>{SCALE_LABEL[card.scale]}</span>
            <span className="muted"> 已填 {filledCount} 项</span>
          </div>
        </div>
      </div>

      <div className="preview-body">
        {sections.length === 0 && (
          <p className="muted">
            左侧还空着。填几个字段，或点 🎲 让骰子先起个头。
          </p>
        )}
        {sections.map(({ group, fields }) => (
          <div className="preview-section" key={group.id}>
            <h4>{group.label}</h4>
            {fields.map((f) => (
              <div className="preview-row" key={f.path}>
                <span className="preview-key">{f.label}</span>
                <span className="preview-val">{fmt(card.values[f.path], f)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="preview-foot">
        <button className="btn btn-primary" onClick={exportJson}>
          导出 JSON
        </button>
        <button className="btn" onClick={copyJson}>
          复制 JSON
        </button>
        <button className="btn btn-ghost" onClick={() => createCard(card)}>
          复制成新卡
        </button>
        {copied && <span className="muted">{copied}</span>}
      </div>
    </div>
  );
}
