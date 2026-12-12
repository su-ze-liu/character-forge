import type { Scale } from '../types';
import { FIELDS } from '../schema/fields';
import { useStore } from '../store/useCardStore';

const LABELS: { id: Scale; label: string; desc: string }[] = [
  { id: 'sfw', label: '安全', desc: '全年龄向，隐藏身体/尺度字段' },
  { id: 'explicit', label: '全开', desc: '开放身体与尺度字段' },
];

export default function ScaleSwitch() {
  const scale = useStore((s) => s.scale);
  const setScale = useStore((s) => s.setScale);

  return (
    <div className="scale-switch">
      <div className="scale-label">尺度</div>
      <div className="scale-btns">
        {LABELS.map((l) => {
          const count = FIELDS.filter((f) => !f.hidden && f.minScale === l.id).length;
          return (
            <button
              key={l.id}
              title={l.desc}
              className={`scale-btn scale-${l.id}${scale === l.id ? ' is-active' : ''}`}
              onClick={() => setScale(l.id)}
            >
              {l.label}
              <em>{count}</em>
            </button>
          );
        })}
      </div>
    </div>
  );
}
