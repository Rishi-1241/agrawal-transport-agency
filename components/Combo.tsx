'use client';
import { useMemo, useState } from 'react';
// Free-text input with instant local suggestions (prefix matches first). Any typed value is accepted.
export default function Combo({ value, onChange, options, onPick, onBlurValue, placeholder, id, limit = 80 }:
  { limit?: number; value: string; onChange: (v: string) => void; options: string[]; onPick?: (v: string) => void; onBlurValue?: (v: string) => void; placeholder?: string; id?: string }) {
  const [open, setOpen] = useState(false); const [hi, setHi] = useState(-1);
  const list = useMemo(() => {
    const t = value.trim().toLowerCase().replace(/[\s/]/g, '');
    const key = (s: string) => s.toLowerCase().replace(/[\s/]/g, '');
    if (!t) return options.slice(0, limit);
    const a = options.filter(o => key(o).startsWith(t)); const b = options.filter(o => !key(o).startsWith(t) && key(o).includes(t));
    return [...a, ...b].filter(o => key(o) !== t).slice(0, limit);
  }, [value, options, limit]);
  const pick = (v: string) => { onChange(v); onPick?.(v); setOpen(false); setHi(-1); };
  return (
    <div className="combo">
      <input id={id} value={value} placeholder={placeholder} autoComplete="off"
        onChange={e => { onChange(e.target.value); setOpen(true); setHi(-1); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => { setOpen(false); onBlurValue?.(value); }, 120)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi(h => Math.min(h + 1, list.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
          else if (e.key === 'Enter' && open && hi >= 0 && list[hi]) { e.preventDefault(); pick(list[hi]); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      <span className="caret" onMouseDown={e => { e.preventDefault(); setOpen(o => !o); }}>▾</span>
      {open && list.length > 0 && <ul>{list.map((o, i) => <li key={o} className={i === hi ? 'hi' : ''} onMouseDown={e => { e.preventDefault(); pick(o); }}>{o}</li>)}</ul>}
    </div>
  );
}
