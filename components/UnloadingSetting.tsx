'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
export default function UnloadingSetting({ value, company }: { value: any; company: string }) {
  const r = useRouter(); const [v, setV] = useState(String(+value)); const [ok, setOk] = useState(false);
  return <div className="card row"><div><label>Default unloading ₹ per bag — {company}</label><input type="number" step="any" value={v} onChange={e => { setV(e.target.value); setOk(false); }} /></div>
    <button className="btn" onClick={async () => { await fetch('/api/settings', { method: 'PATCH', body: JSON.stringify({ unloading_rate: v }) }); setOk(true); r.refresh(); }}>Save</button>
    {ok && <span className="ok">Saved ✓</span>}
    <span className="mute" style={{ flex: 1 }}>Labour unloading pay (Labour report) and the fallback for entries whose party / DMO has no unloading rate (societies: ₹4).</span></div>;
}
