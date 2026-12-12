import { useRef } from 'react';
import { useStore } from '../store/useCardStore';
import { cardTitle, parseCard } from '../export/toJson';

const SCALE_LABEL = { sfw: '安全', explicit: '全开' } as const;

export default function CardList({ onClose }: { onClose: () => void }) {
  const cards = useStore((s) => s.cards);
  const currentId = useStore((s) => s.currentId);
  const selectCard = useStore((s) => s.selectCard);
  const deleteCard = useStore((s) => s.deleteCard);
  const createCard = useStore((s) => s.createCard);
  const importCard = useStore((s) => s.importCard);
  const fileRef = useRef<HTMLInputElement>(null);

  const onImport = async (file: File) => {
    const text = await file.text();
    try {
      importCard(parseCard(text));
      onClose();
    } catch (e) {
      alert(`导入失败：${(e as Error).message}`);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog dialog-wide" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <strong>卡片库（{cards.length}）</strong>
          <button className="fab fab-ghost" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="dialog-body">
          <div className="row-actions" style={{ marginBottom: 12 }}>
            <button className="btn btn-primary" onClick={() => createCard()}>
              + 新建空白卡
            </button>
            <button className="btn" onClick={() => fileRef.current?.click()}>
              导入 JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onImport(f);
                e.target.value = '';
              }}
            />
            <span className="muted">数据全部存在本机浏览器，关掉页面也不会丢</span>
          </div>

          <div className="card-items">
            {cards.map((c) => (
              <div className={`card-item${c.id === currentId ? ' is-active' : ''}`} key={c.id}>
                <button
                  className="card-item-main"
                  onClick={() => {
                    selectCard(c.id);
                    onClose();
                  }}
                >
                  <span className="card-item-title">{cardTitle(c)}</span>
                  <span className="card-item-meta">
                    <span className={`badge badge-${c.scale}`}>{SCALE_LABEL[c.scale]}</span>
                    <span className="muted">
                      {new Date(c.updatedAt).toLocaleString('zh-CN', { hour12: false })}
                    </span>
                  </span>
                </button>
                <div className="card-item-actions">
                  <button className="fab fab-ghost" title="复制这张卡" onClick={() => createCard(c)}>
                    ⧉
                  </button>
                  <button
                    className="fab fab-ghost fab-danger"
                    title="删除"
                    onClick={() => {
                      if (confirm(`删除「${cardTitle(c)}」？此操作不可撤销。`)) deleteCard(c.id);
                    }}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
