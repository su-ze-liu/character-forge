import { useRef, useState } from 'react';
import type { FieldDef } from '../types';
import { WIDGETS } from './Widgets';
import { useCurrentCard, useOptions, useStore } from '../store/useCardStore';
import { rollField, rollNamePartial } from '../engine/dice';
import { effectiveBasis, GENDER_BASIS_INFO } from '../engine/gender';
import { isStale } from '../rules/linkage';
import { buildGenerateMessages, buildInspireMessages, parseCandidates } from '../engine/prompt';
import { isEmptyValue } from '../engine/format';
import { chatOnce, llmReady, streamChat } from '../api/llm';

interface Props {
  field: FieldDef;
}

/** 把 fetch 的原始报错翻成人话 */
function humanize(e: unknown): string {
  const msg = (e as Error)?.message ?? String(e);
  if (/Failed to fetch|NetworkError|Load failed|fetch failed/i.test(msg)) {
    return '连不上接口：检查「设置」里的 baseUrl 是否正确、服务是否已启动、有没有被 CORS 拦掉。';
  }
  if (/\b(401|403)\b/.test(msg)) return `${msg}（apiKey 可能无效，或该 key 没有这个模型的权限）`;
  if (/\b404\b/.test(msg)) return `${msg}（baseUrl 末尾通常要带 /v1）`;
  if (/\b(429)\b/.test(msg)) return `${msg}（请求太频繁或额度用完了）`;
  return msg;
}

function CandidateDialog({
  title,
  candidates,
  onPick,
  onClose,
}: {
  title: string;
  candidates: string[];
  onPick: (v: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <strong>💡 {title} · 候选</strong>
          <button className="fab fab-ghost" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="dialog-body">
          {candidates.length === 0 && <p className="muted">模型没给出可解析的候选，换个说法再试一次。</p>}
          {candidates.map((c, i) => (
            <button key={`${c}-${i}`} className="candidate" onClick={() => onPick(c)}>
              <span className="candidate-idx">{i + 1}</span>
              <span>{c}</span>
            </button>
          ))}
        </div>
        <div className="dialog-foot muted">点一条直接填入；不满意就关掉重新点 💡 换一批。</div>
      </div>
    </div>
  );
}

export default function FieldShell({ field }: Props) {
  const card = useCurrentCard();
  const setValue = useStore((s) => s.setValue);
  const clearField = useStore((s) => s.clearField);
  const nameSystem = useStore((s) => s.nameSystem);
  const setNameSystem = useStore((s) => s.setNameSystem);
  const scale = useStore((s) => s.scale);
  const llm = useStore((s) => s.llm);
  const toggleLock = useStore((s) => s.toggleLock);
  const resolve = useOptions();

  const [busy, setBusy] = useState<null | 'gen' | 'inspire'>(null);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState('');
  const [cands, setCands] = useState<string[] | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const options = resolve(field.path);
  const value = card.values[field.path];
  // ⚠ 只对「候选集被联动收窄」的字段有意义；自由输入类字段不该报这个
  const linkable = ['radio', 'multitag'].includes(field.widget);
  const stale = linkable && isStale(field.path, value, options);

  const isName = field.path === 'basic.name';
  const lockSurname = card.locks.includes('basic.name$surname');
  const lockGiven = card.locks.includes('basic.name$given');

  const showDice = Boolean(field.dice && field.dice !== 'none');
  const showGen = ['text', 'longtext', 'lines'].includes(field.widget);
  const canInspire =
    !['table', 'multislider'].includes(field.widget) &&
    (Boolean(field.bank) ||
      ['text', 'longtext', 'lines', 'combo', 'textchoice', 'expandpick'].includes(field.widget));
  const showInspire = canInspire;

  const Widget = WIDGETS[field.widget];

  const chips = field.chips
    ? {
        options: field.chips,
        value: String(card.values[field.chipsPath ?? field.path] ?? ''),
        onChange: (v: string) => setValue(field.chipsPath ?? field.path, v),
        info: GENDER_BASIS_INFO,
      }
    : undefined;

  const onDice = () => {
    setErr('');
    if (isName) {
      setValue(
        field.path,
        rollNamePartial(
          effectiveBasis(card.values),
          nameSystem,
          card.values['basic.age'],
          card.values['basic.name'],
          lockSurname,
          lockGiven
        )
      );
      return;
    }
    const v = rollField(field, card.values, () => options, nameSystem);
    if (v !== undefined) setValue(field.path, v);
    else setErr('这一栏没法用骰子自动填（需要先填依赖字段）。');
  };

  const onGenerate = async () => {
    if (!llmReady(llm)) {
      setErr('先在右上角「设置」里填 baseUrl 与 model。');
      return;
    }
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy('gen');
    setErr('');
    setDraft('');
    let acc = '';
    try {
      await streamChat(
        llm,
        buildGenerateMessages(field, card.values, scale),
        (d) => {
          acc += d;
          setDraft(acc);
        },
        ac.signal
      );
      const clean = acc.trim().replace(/^["「『]/, '').replace(/["」』]$/, '');
      if (field.widget === 'lines') {
        const lines = clean
          .split(/\r?\n/)
          .map((s) => s.replace(/^\s*\d+[.、)）]\s*/, '').trim())
          .filter(Boolean)
          .slice(0, field.lineCount ?? 3);
        setValue(field.path, lines);
      } else if (clean) {
        setValue(field.path, clean);
      }
    } catch (e) {
      const er = e as Error;
      if (er.name !== 'AbortError') setErr(humanize(e));
    } finally {
      setBusy(null);
      setDraft('');
    }
  };

  const onInspire = async () => {
    if (!llmReady(llm)) {
      setErr('先在右上角「设置」里填 baseUrl 与 model。');
      return;
    }
    setBusy('inspire');
    setErr('');
    try {
      const raw = await chatOnce(llm, buildInspireMessages(field, card.values, scale));
      setCands(parseCandidates(raw));
    } catch (e) {
      setErr(humanize(e));
    } finally {
      setBusy(null);
    }
  };

  const pickCandidate = (v: string) => {
    if (field.widget === 'multitag') {
      const cur = Array.isArray(value) ? (value as string[]) : [];
      const max = field.maxTags ?? 5;
      if (!cur.includes(v) && cur.length < max) setValue(field.path, [...cur, v]);
    } else if (field.widget === 'lines') {
      const cur = Array.isArray(value) ? (value as string[]) : [];
      const next = [...cur, v].slice(0, field.lineCount ?? 3);
      setValue(field.path, next);
    } else {
      setValue(field.path, v);
    }
    setCands(null);
  };

  const hasValue = !isEmptyValue(value);

  return (
    <div className={`field${stale ? ' is-stale' : ''}`}>
      <div className="field-head">
        <label className="field-label">
          {field.label}
          {field.required && <b className="req">*</b>}
        </label>
        <div className="field-actions">
          {showDice && (
            <button className="fab" title="🎲 本地随机，不联网不花钱" onClick={onDice} disabled={busy !== null}>
              🎲
            </button>
          )}
          {showGen && (
            <button className="fab" title="✨ 让 AI 写这一栏" onClick={onGenerate} disabled={busy !== null}>
              {busy === 'gen' ? '…' : '✨'}
            </button>
          )}
          {showInspire && (
            <button className="fab" title="💡 AI 只给候选，你来挑" onClick={onInspire} disabled={busy !== null}>
              {busy === 'inspire' ? '…' : '💡'}
            </button>
          )}
          {hasValue && (
            <button className="fab fab-ghost" title="清空这一栏" onClick={() => clearField(field.path)}>
              ×
            </button>
          )}
        </div>
      </div>

      {stale && (
        <div className="field-warn">
          ⚠ 现有值已不在当前联动候选内（改性别/年龄/身份后常见）。填了就保留，不自动覆盖；想换可点 🎲。
        </div>
      )}

      <Widget
        field={field}
        value={value}
        onChange={(v) => setValue(field.path, v)}
        options={options}
        chips={chips}
        basis={effectiveBasis(card.values)}
      />

      {isName && (
        <div className="name-extra">
          <div className="seg" title="命名体系">
            <button
              className={`seg-btn${nameSystem === 'zh' ? ' is-active' : ''}`}
              onClick={() => setNameSystem('zh')}
            >
              中
            </button>
            <button
              className={`seg-btn${nameSystem === 'west' ? ' is-active' : ''}`}
              onClick={() => setNameSystem('west')}
            >
              西
            </button>
          </div>
          <button
            className={`lockchip${lockSurname ? ' is-on' : ''}`}
            title="锁住姓氏，🎲 只重掷名"
            onClick={() => toggleLock('basic.name$surname')}
          >
            {lockSurname ? '🔒' : '🔓'} 姓
          </button>
          <button
            className={`lockchip${lockGiven ? ' is-on' : ''}`}
            title="锁住名字，🎲 只重掷姓"
            onClick={() => toggleLock('basic.name$given')}
          >
            {lockGiven ? '🔒' : '🔓'} 名
          </button>
          <span className="name-extra-tip">
            {lockSurname && lockGiven
              ? '两部分都锁了'
              : lockSurname
                ? '只换名'
                : lockGiven
                  ? '只换姓'
                  : ''}
          </span>
        </div>
      )}

      {busy === 'gen' && <pre className="field-draft">{draft || '生成中…'}</pre>}
      {err && <div className="field-err">{err}</div>}

      {cands && (
        <CandidateDialog
          title={field.label}
          candidates={cands}
          onPick={pickCandidate}
          onClose={() => setCands(null)}
        />
      )}
    </div>
  );
}
