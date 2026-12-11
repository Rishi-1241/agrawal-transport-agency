'use client';
import { useEffect, useState } from 'react';
import Combo from './Combo';
import { retiredProduct } from '@/lib/config';
import { cleanName, normKey } from '@/lib/normalize';

// Products of a rack: type to search the product master (same type-ahead as the entry form), pick one and it becomes a tag.
// A name that is not in the master is added to it when the rack is saved (press Enter to accept the typed name).
export default function ProductPicker({ value, onChange, defaults = [] }: { value: string[]; onChange: (v: string[]) => void; defaults?: string[] }) {
 const [master, setMaster] = useState<string[]>([]); const [text, setText] = useState('');
 useEffect(() => { fetch('/api/masters', { cache: 'no-store' }).then(r => r.json()).then(m => setMaster(m.product ?? [])); }, []);
 const options = [...new Set([...defaults, ...master.filter(p => !retiredProduct(p))])].filter(p => !value.includes(p));
 const add = (n: string) => { n = cleanName(n); if (n && !value.some(v => normKey(v) === normKey(n))) onChange([...value, n]); setText(''); };
 return <div onKeyDown={e => { if (e.key === 'Enter' && !e.defaultPrevented) { e.preventDefault(); add(text); } }}>
 <label>Product(s) in this rack</label>
 <div className="row" style={{ alignItems: 'center', gap: 8 }}>
 <div style={{ width: 260 }}>
 <Combo value={text} options={options} placeholder="Type to search products…" limit={40} onChange={setText} onPick={add}
 onBlurValue={v => { const hit = options.find(o => normKey(o) === normKey(v)); if (hit) add(hit); }} />
 </div>
 {value.map(p => <span key={p} className="chip" style={{ background: '#1d4ed8', color: '#fff' }}>{p} <b style={{ cursor: 'pointer' }} title="Remove" onClick={() => onChange(value.filter(x => x !== p))}>✕</b></span>)}
 </div>
 </div>;
}
