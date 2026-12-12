import { useState } from 'react';
import { useStore } from '../store/useCardStore';
import { BANKS } from '../wordbank/banks';
import { EDITABLE_BANKS } from '../wordbank';
import { ZH_NAME_SOURCES, WEST_NAME_SOURCES } from '../wordbank';

export default function Settings({ onClose }: { onClose: () => void }) {
  const llm = useStore((s) => s.llm);
  const setLlm = useStore((s) => s.setLlm);
  const overrides = useStore((s) => s.bankOverrides);
  const setBankOverride = useStore((s) => s.setBankOverride);
  const resetBank = useStore((s) => s.resetBank);

  const [bankKey, setBankKey] = useState(EDITABLE_BANKS[0] ?? 'identity');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedMsg, setSavedMsg] = useState('');

  const baseList = overrides[bankKey] ?? BANKS[bankKey] ?? [];
  const textValue = drafts[bankKey] ?? baseList.join('\n');

  const saveBank = () => {
    const list = textValue
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    setBankOverride(bankKey, list);
    setDrafts((d) => {
      const next = { ...d };
      delete next[bankKey];
      return next;
    });
    setSavedMsg(`已保存「${bankKey}」共 ${list.length} 条`);
    setTimeout(() => setSavedMsg(''), 2500);
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog dialog-wide" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <strong>设置</strong>
          <button className="fab fab-ghost" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="dialog-body settings">
          <section>
            <h3>模型接口（OpenAI 兼容）</h3>
            <p className="muted">
              只用于 ✨（写这一栏）和 💡（给候选）。🎲 骰子永远走本地，不联网。
            </p>
            <div className="form-row">
              <label>baseUrl</label>
              <input
                className="w-input"
                value={llm.baseUrl}
                placeholder="https://api.deepseek.com/v1"
                onChange={(e) => setLlm({ baseUrl: e.target.value })}
              />
            </div>
            <div className="form-row">
              <label>apiKey</label>
              <input
                className="w-input"
                type="password"
                value={llm.apiKey}
                placeholder="sk-..."
                onChange={(e) => setLlm({ apiKey: e.target.value })}
              />
            </div>
            <div className="form-row">
              <label>model</label>
              <input
                className="w-input"
                value={llm.model}
                placeholder="deepseek-chat"
                onChange={(e) => setLlm({ model: e.target.value })}
              />
            </div>
            <div className="form-row">
              <label>temperature</label>
              <div className="w-slider">
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={llm.temperature}
                  onChange={(e) => setLlm({ temperature: Number(e.target.value) })}
                />
                <span className="w-slider-val">{llm.temperature.toFixed(2)}</span>
              </div>
            </div>
            <p className="muted">
              apiKey 只存在这台浏览器的 localStorage 里，不上传任何第三方服务。
            </p>
          </section>

          <section>
            <h3>姓名数据来源</h3>
            <p className="muted">
              命名体系（中 / 西）已经移到「基础 → 姓名」那一栏，填的时候直接切。
            </p>
            <div className="sources">
              <h4>全部公开统计，无自行编造</h4>
              <ul>
                {[...ZH_NAME_SOURCES, ...WEST_NAME_SOURCES].map((s) => (
                  <li key={s.url + s.label}>
                    <a href={s.url} target="_blank" rel="noreferrer">
                      {s.label}
                    </a>
                    <span className="muted"> · {s.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section>
            <h3>词库编辑</h3>
            <div className="form-row">
              <label>词库</label>
              <select
                className="w-input"
                value={bankKey}
                onChange={(e) => setBankKey(e.target.value)}
              >
                {EDITABLE_BANKS.map((k) => (
                  <option value={k} key={k}>
                    {k}（{overrides[k]?.length ?? BANKS[k].length} 条）
                  </option>
                ))}
              </select>
            </div>
            <textarea
              className="w-textarea"
              rows={10}
              value={textValue}
              onChange={(e) => setDrafts((d) => ({ ...d, [bankKey]: e.target.value }))}
            />
            <div className="row-actions">
              <button className="btn" onClick={saveBank}>
                保存这一份词库
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  resetBank(bankKey);
                  setDrafts((d) => {
                    const next = { ...d };
                    delete next[bankKey];
                    return next;
                  });
                }}
              >
                恢复默认
              </button>
              <span className="muted">{savedMsg || '一行一条，空行自动忽略'}</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
