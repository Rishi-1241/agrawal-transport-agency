'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
export default function OwnersPanel({ owners }: { owners: { id: number; name: string; trucks: number }[] }) {
  const r = useRouter(); const [name, setName] = useState(''); const [err, setErr] = useState('');
  const call = async (method: string, body?: any, qs = '') => { const x = await fetch('/api/owners' + qs, { method, body: body && JSON.stringify(body) }); if (!x.ok) setErr((await x.json()).error); else { setErr(''); r.refresh(); } return x.ok; };
  return <>
    <form className="card row" onSubmit={async e => { e.preventDefault(); if (await call('POST', { name })) setName(''); }}>
      <div style={{ minWidth: 240 }}><label>New vehicle owner</label><input value={name} onChange={e => setName(e.target.value)} required /></div><button className="btn">+ Add</button>{err && <span className="bad">{err}</span>}</form>
    <p className="mute">Owners are shared by both companies. Assign a vehicle to an owner in the Trucks tab.</p>
    <div className="tw"><table><thead><tr><th>Owner</th><th className="n">Vehicles</th><th></th></tr></thead><tbody>{owners.map(o => (
      <tr key={o.id}><td>{o.name}</td><td className="n">{o.trucks}</td><td style={{ display: 'flex', gap: 6 }}>
        <button className="btn ghost sm" onClick={() => { const n = prompt('Rename owner', o.name); if (n) call('PATCH', { id: o.id, name: n }); }}>Rename</button>
        <button className="btn red sm" onClick={() => confirm('Delete owner? Vehicles will show no owner.') && call('DELETE', undefined, `?id=${o.id}`)}>Delete</button></td></tr>))}</tbody></table></div></>;
}
