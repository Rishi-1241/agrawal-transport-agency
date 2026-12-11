'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MASTER_COLS } from './masterFields';
type Opt = { id: number; name: string };
// Add a master entry with its details (e.g. party + GSTIN + bill-to DMO/dealer; product + name on bill + HSN).
export default function MasterAdd({ kind, label, owners, parents = [] }: { kind: string; label: string; owners: Opt[]; parents?: Opt[] }) {
  const r = useRouter(); const [name, setName] = useState(''); const [f, setF] = useState<Record<string, string>>({}); const [owner, setOwner] = useState(''); const [err, setErr] = useState('');
  return <form className="card row" onSubmit={async e => {
    e.preventDefault();
    const x = await fetch('/api/masters', { method: 'POST', body: JSON.stringify({ kind, name, ...f, owner_id: owner }) });
    if (!x.ok) return setErr((await x.json()).error); setErr(''); setName(''); setF({}); setOwner(''); r.refresh();
  }}>
    <div style={{ minWidth: 240 }}><label>New {label}</label><input value={name} onChange={e => setName(e.target.value)} required placeholder={kind === 'truck' ? 'e.g. MP19HA/1852' : ''} /></div>
    {(MASTER_COLS[kind] ?? []).map(c => <div key={c.k}><label>{c.label}</label>
      {c.t === 'parent' ? <select value={f[c.k] ?? ''} onChange={e => setF({ ...f, [c.k]: e.target.value })}><option value="">— none —</option>{parents.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        : c.t === 'select' ? <select value={f[c.k] ?? ''} onChange={e => setF({ ...f, [c.k]: e.target.value })}><option value="">—</option>{c.options!.map(o => <option key={o}>{o}</option>)}</select>
        : <input type={c.t} step="any" style={{ width: c.w ?? 110 }} value={f[c.k] ?? ''} onChange={e => setF({ ...f, [c.k]: e.target.value })} />}</div>)}
    {kind === 'truck' && <div style={{ minWidth: 200 }}><label>Motor Malik (Owner)</label><select value={owner} onChange={e => setOwner(e.target.value)}><option value="">— none —</option>{owners.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>}
    <button className="btn">+ Add</button>{err && <span className="bad">{err}</span>}
  </form>;
}
