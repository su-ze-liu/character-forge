import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  value: string;
  options: string[];
  placeholder?: string;
  className?: string;
  onChange: (v: string) => void;
}

/**
 * 带候选下拉的输入框。
 *
 * 不用原生 <datalist>：那是浏览器自带的弹出层，样式不可控，
 * WebView2 里还经常点不开。这里自己画面板，用 portal 挂到 body，
 * 免得被表格 / group 的 overflow:hidden 裁掉。
 */
export default function SuggestInput({ value, options, placeholder, className, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [rect, setRect] = useState<{ left: number; top: number; width: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const list = useMemo(() => {
    const q = query.trim();
    const pool = q ? options.filter((o) => o.includes(q)) : options;
    return pool.slice(0, 80);
  }, [options, query]);

  const place = () => {
    const el = inputRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setRect({ left: r.left, top: r.bottom + 4, width: r.width });
  };

  const openPanel = () => {
    place();
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (inputRef.current && inputRef.current.contains(t)) return;
      if (document.querySelector('.suggest-panel')?.contains(t)) return;
      setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  const pick = (v: string) => {
    onChange(v);
    setQuery('');
    setOpen(false);
  };

  return (
    <>
      <input
        ref={inputRef}
        className={className}
        value={value}
        placeholder={placeholder ?? ''}
        onChange={(e) => {
          onChange(e.target.value);
          setQuery(e.target.value);
          if (!open) openPanel();
        }}
        onFocus={() => {
          setQuery(value);
          openPanel();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
          if (e.key === 'Enter' && open && list.length > 0) {
            e.preventDefault();
            pick(list[0]);
          }
        }}
      />
      {open &&
        rect &&
        createPortal(
          <div
            className="suggest-panel"
            style={{ left: rect.left, top: rect.top, width: Math.max(rect.width, 160) }}
          >
            {list.length === 0 && <div className="suggest-empty">没有匹配项，直接输入即可</div>}
            {list.map((o) => (
              <button
                key={o}
                type="button"
                className={`suggest-item${o === value ? ' is-active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(o);
                }}
              >
                {o}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
