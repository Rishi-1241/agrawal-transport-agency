'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MASTER_COLS, type MF } from './masterFields';
type M = { id: number; name: string; use_count: number; owner_id: number | null } & Record<string, any>;
type Opt = { id: number; name: string };
// One master entry: rename (offers a merge when the name already exists), edit detail fields inline (saved on leaving the box), delete when unused.
export default function MasterRow({ m, kind, owners, parents = [] }: { m: M; kind: string; owners: Opt[]; parents?: Opt[] }) {
  const r = useRouter(); const [edit, setEdit] = useState(false); const [v, setV] = useState(m.name); const [err, setErr] = useState('');
  const [f, setF] = useState<Record<string, string>>(Object.fromEntries((MASTER_COLS[kind] ?? []).map(c => [c.k, m[c.k] == null ? '' : String(m[c.k])])));
  const call = async (method: string, body?: any) => {
    const x = await fetch(`/api/masters/${m.id}`, { method, body: body && JSON.stringify(body) }); const j = await x.json();
    if (x.status === 409 && j.canMerge) { if (confirm(j.error + '\nAll records of this entry will move to the existing one.')) return call('PATCH', { ...body, merge: true }); return; }
    if (!x.ok) setErr(j.error); else { setErr(''); setEdit(false); r.refresh(); }
  };
  const save = (c: MF, val = f[c.k]) => { if (val !== (m[c.k] == null ? '' : String(m[c.k]))) call('PATCH', { [c.k]: val }); };
  return <tr>
    <td>{edit ? <input value={v} onChange={e => setV(e.target.value)} autoFocus onKeyDown={e => e.key === 'Enter' && call('PATCH', { name: v })} /> : m.name}</td>
    {(MASTER_COLS[kind] ?? []).map(c => <td key={c.k} className={c.t === 'number' ? 'n' : ''}>
      {c.t === 'parent' ? <select value={f[c.k]} onChange={e => { setF({ ...f, [c.k]: e.target.value }); save(c, e.target.value); }}><option value="">— none —</option>{parents.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        : c.t === 'select' ? <select value={f[c.k]} onChange={e => { setF({ ...f, [c.k]: e.target.value }); save(c, e.target.value); }}><option value="">—</option>{c.options!.map(o => <option key={o}>{o}</option>)}</select>
        : <input type={c.t} step="any" placeholder="—" style={{ width: c.w ?? 100, textAlign: c.t === 'number' ? 'right' : 'left' }} value={f[c.k]}
            onChange={e => setF({ ...f, [c.k]: e.target.value })} onBlur={() => save(c)} />}</td>)}
    {kind === 'truck' && <td><select value={m.owner_id ?? ''} onChange={e => call('PATCH', { owner_id: e.target.value })}><option value="">— none —</option>{owners.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></td>}
    <td className="n">{m.use_count}</td>
    <td style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{edit
      ? <><button className="btn sm" onClick={() => call('PATCH', { name: v })}>Save</button><button className="btn ghost sm" onClick={() => setEdit(false)}>Cancel</button></>
      : <><button className="btn ghost sm" onClick={() => setEdit(true)}>Rename</button><button className="btn red sm" onClick={() => confirm('Delete?') && call('DELETE')}>Delete</button></>}
      {err && <span className="bad">{err}</span>}</td></tr>;
}
