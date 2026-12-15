'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { fmtN, fmtMT } from './format';
import { allot } from '@/lib/calc';
type W = { id: number; sl_no: number; wagon_no: string; wagon_type: string; product: string; bags: number; qty_mt: any; delivery_no: string; labourer: string | null };

// Wagon → labourer allotment. "Auto-allot" splits wagons (in sl. order) equally among the ticked labourers; each wagon can then be changed.
export default function WagonMap({ rackId, wagons, labourers }: { rackId: number; wagons: W[]; labourers: string[] }) {
  const r = useRouter(); const [rows, setRows] = useState(wagons); const [saved, setSaved] = useState(true); const [busy, setBusy] = useState(false);
  const used = [...new Set(wagons.map(w => w.labourer).filter(Boolean))] as string[];
  const [pick, setPick] = useState<string[]>(used.length ? used : labourers.slice(0, Math.min(7, labourers.length)));
  const per = pick.length ? Math.floor(rows.length / pick.length) : 0, rem = pick.length ? rows.length % pick.length : 0;
  const sum = new Map<string, { n: number; bags: number }>();
  for (const w of rows) if (w.labourer) { const s = sum.get(w.labourer) ?? { n: 0, bags: 0 }; s.n++; s.bags += w.bags ?? 0; sum.set(w.labourer, s); }
  const un = rows.filter(w => !w.labourer).length;
  // Save the table as shown (by wagon id). The screen updates first, then it is saved.
  const apply = async (list: W[]) => {
    setBusy(true);
    // x-quiet: this component shows its own popup (global Toaster stays silent for this call)
    const x = await fetch(`/api/racks/${rackId}/wagons`, { method: 'PUT', headers: { 'x-quiet': '1' }, body: JSON.stringify({ rows: list.map(w => ({ id: w.id, labourer: w.labourer })) }) }).catch(() => null);
    setBusy(false);
    if (!x?.ok) return (window as any).appToast?.('Error saving, please try again', true);
    setSaved(true); (window as any).appToast?.('Saved changes', false); r.refresh();
  };
  const auto = () => { const a = allot(rows, pick.map((_, i) => i)); const next = rows.map((w, i) => ({ ...w, labourer: a[i] == null ? null : pick[a[i]!] })); setRows(next); apply(next); };
  if (!rows.length) return <div className="card mute">No wagons yet. Upload the RR Excel in + New Rack.</div>;
  return <>
    <div className="card">
      <label>Labourers for this rack ({pick.length}) — {pick.length ? `${per} wagon${per === 1 ? '' : 's'} each${rem ? `, first ${rem} get one extra` : ''}` : 'tick at least one'}</label>
      <div className="chips">{labourers.map(n => <label key={n} className="chip" style={{ cursor: 'pointer' }}>
        <input type="checkbox" checked={pick.includes(n)} onChange={e => setPick(p => e.target.checked ? [...p, n] : p.filter(x => x !== n))} /> {n}</label>)}</div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn" disabled={!pick.length || busy} onClick={auto}>{busy ? 'Saving…' : `Auto-allot ${rows.length} wagons`}</button>
        <button className="btn ghost" disabled={saved || busy} onClick={() => apply(rows)}>Save changes</button>
        {un > 0 && <span className="bad">{un} wagon{un > 1 ? 's' : ''} not allotted</span>}
      </div>
    </div>
    <div className="tw"><table><thead><tr><th>Labourer</th><th className="n">Wagons</th><th className="n">Bags (= unloading)</th></tr></thead>
      <tbody>{[...sum].map(([n, s]) => <tr key={n}><td><b>{n}</b></td><td className="n">{s.n}</td><td className="n">{s.bags}</td></tr>)}</tbody></table></div>
    <div className="tw"><table><thead><tr><th>Sl</th><th>Wagon No.</th><th>Type</th><th>Product</th><th className="n">Bags</th><th className="n">MT</th><th>Delivery No.</th><th>Labourer</th></tr></thead>
      <tbody>{rows.map((w, i) => <tr key={w.id}><td>{w.sl_no}</td><td>{w.wagon_no}</td><td>{w.wagon_type}</td><td>{w.product}</td><td className="n">{w.bags}</td><td className="n">{fmtMT(w.qty_mt)}</td><td>{w.delivery_no}</td>
        <td><select value={w.labourer ?? ''} onChange={e => { setSaved(false); setRows(rs => rs.map((y, j) => j === i ? { ...y, labourer: e.target.value || null } : y)); }}>
          <option value="">— none —</option>{labourers.map(n => <option key={n}>{n}</option>)}</select></td></tr>)}</tbody></table></div>
  </>;
}
