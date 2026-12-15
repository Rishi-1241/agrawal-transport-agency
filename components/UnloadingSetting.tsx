'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
export default function UnloadingSetting({ value, company }: { value: any; company: string }) {
  const r = useRouter(); const [v, setV] = useState(String(+value));
  // one popup for the result (x-quiet keeps the global Toaster from adding a second one)
  const save = async () => {
    const x = await fetch('/api/settings', { method: 'PATCH', headers: { 'x-quiet': '1' }, body: JSON.stringify({ unloading_rate: v }) }).catch(() => null);
    if (!x?.ok) return (window as any).appToast?.('Error saving, please try again', true);
    (window as any).appToast?.('Saved changes', false); r.refresh();
  };
  return <div className="card row"><div><label>Default unloading ₹ per bag — {company}</label><input type="number" step="any" value={v} onChange={e => setV(e.target.value)} /></div>
    <button className="btn" onClick={save}>Save</button>
    <span className="mute" style={{ flex: 1 }}>Labour unloading pay (Labour report) and the fallback for entries whose party / DMO has no unloading rate (societies: ₹4).</span></div>;
}
