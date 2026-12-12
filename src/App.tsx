import { useCallback, useEffect, useRef, useState } from 'react';
import { GROUPS } from './schema/groups';
import { FIELDS_BY_GROUP } from './schema/fields';
import { SCALE_ORDER } from './types';
import GroupPanel from './components/GroupPanel';
import ScaleSwitch from './components/ScaleSwitch';
import Settings from './components/Settings';
import CardList from './components/CardList';
import Preview from './components/Preview';
import { useCurrentCard, useStore } from './store/useCardStore';
import { isEmptyValue } from './engine/format';
import { llmReady } from './api/llm';

export default function App() {
  const [showSettings, setShowSettings] = useState(false);
  const [showLib, setShowLib] = useState(false);
  const [page, setPage] = useState(0);
  const formRef = useRef<HTMLDivElement>(null);

  const cards = useStore((s) => s.cards);
  const currentId = useStore((s) => s.currentId);
  const scale = useStore((s) => s.scale);
  const llm = useStore((s) => s.llm);
  const createCard = useStore((s) => s.createCard);
  const rollEmpty = useStore((s) => s.rollEmpty);
  const deleteCard = useStore((s) => s.deleteCard);
  const card = useCurrentCard();

  const rank = SCALE_ORDER[scale];
  const counts = GROUPS.map((g) => {
    const fields = (FIELDS_BY_GROUP[g.id] ?? []).filter(
      (f) => !f.hidden && SCALE_ORDER[f.minScale] <= rank
    );
    return {
      filled: fields.filter((f) => !isEmptyValue(card.values[f.path])).length,
      total: fields.length,
    };
  });

  const go = useCallback((next: number) => {
    setPage(Math.max(0, Math.min(GROUPS.length - 1, next)));
    formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // ← / → 翻页（在输入框里打字时不触发）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable) return;
      if (e.key === 'ArrowLeft') go(page - 1);
      if (e.key === 'ArrowRight') go(page + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page, go]);

  const ready = llmReady(llm);
  const isLast = page === GROUPS.length - 1;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">✦</span>
          <span className="brand-name">人物卡工坊</span>
          <span className="brand-sub">四页 · AI 可选</span>
        </div>

        <ScaleSwitch />

        <div className="topbar-actions">
          <button className="btn" onClick={rollEmpty} title="只填还空着的字段，已有值一个都不动；纯本地随机">
            🎲 随机填空
          </button>
          <button className="btn" onClick={() => createCard()}>
            + 新建
          </button>
          <button className="btn" onClick={() => setShowLib(true)}>
            卡片库 {cards.length}
          </button>
          <button className="btn" onClick={() => setShowSettings(true)}>
            设置
            <span className={`dot${ready ? ' dot-ok' : ' dot-off'}`} title={ready ? 'API 已配置' : 'API 未配置'} />
          </button>
        </div>
      </header>

      <main className="layout">
        <aside className="left-nav">
          <div className="nav-title">页</div>
          {GROUPS.map((g, i) => (
            <button
              key={g.id}
              className={`nav-item${page === i ? ' is-active' : ''}`}
              onClick={() => go(i)}
            >
              <span className="nav-icon">{g.icon}</span>
              <span className="nav-label">
                <span className="nav-label-text">{g.label}</span>
                <span className="nav-label-sub">
                  第 {i + 1} 页 · {counts[i].filled}/{counts[i].total}
                </span>
              </span>
            </button>
          ))}

          <div className="nav-divider" />
          <button
            className="btn btn-ghost nav-danger"
            onClick={() => {
              const cur = cards.find((c) => c.id === currentId);
              if (cur && confirm('删除当前这张卡？不可撤销。')) deleteCard(cur.id);
            }}
          >
            删除当前卡
          </button>
        </aside>

        <div className="form-col" ref={formRef}>
          <div className="page-head">
            <span className="page-kicker">第 {page + 1} 页 / 共 {GROUPS.length} 页</span>
            <span className="page-step">
              {GROUPS.map((g, i) => (
                <i key={g.id} className={i === page ? 'is-on' : ''} />
              ))}
            </span>
          </div>

          <GroupPanel group={GROUPS[page]} flat />

          <div className="pager">
            <button className="btn" disabled={page === 0} onClick={() => go(page - 1)}>
              ← 上一页
            </button>
            <div className="pager-dots">
              {GROUPS.map((g, i) => (
                <button
                  key={g.id}
                  className={`dot-btn${page === i ? ' is-active' : ''}`}
                  title={g.label}
                  onClick={() => go(i)}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            {isLast ? (
              <button className="btn" onClick={() => go(0)}>
                回到第一页 ↺
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => go(page + 1)}>
                下一页 →
              </button>
            )}
          </div>
        </div>

        <aside className="right-col">
          <Preview />
        </aside>
      </main>

      {showSettings && <Settings onClose={() => setShowSettings(false)} />}
      {showLib && <CardList onClose={() => setShowLib(false)} />}
    </div>
  );
}
