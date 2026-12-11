'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useRRPreview, uploadRR } from './RRPreview';
import { fmtN } from './format';
import ProductPicker from './ProductPicker';

// New rack: date + RR No. + RR Excel (preview). Nothing is saved until "Create rack". Wagon allotment is done later in its own section.
export default function NewRack({ defaults = [] }: { defaults?: string[] }) {
  const r = useRouter(); const rr = useRRPreview();
  const [v, setV] = useState({ rack_date: new Date().toISOString().slice(0, 10), rr_no: '' }); const [products, setProducts] = useState<string[]>(defaults);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const p = rr.p; const wagons = p?.wagons ?? [];
  const rrNo = v.rr_no.trim() || p?.rrNos[0] || '';
  const mismatch = v.rr_no.trim() && p?.rrNos.length && !p.rrNos.includes(v.rr_no.trim());
  async function create() {
    if (busy) return; if (!products.length) return setErr('Select at least one product for this rack');
 setBusy(true); setErr('');
    const x = await (await fetch('/api/racks', { method: 'POST', body: JSON.stringify({ ...v, rr_no: rrNo, products }) })).json();
    if (!x.id) { setBusy(false); return setErr(x.error ?? 'Could not create rack'); }
    if (rr.file) { const m = await uploadRR(x.id, rr.file, rrNo); if (!m.t.includes('wagons uploaded')) alert(`Rack created, but the file failed: ${m.t}`); }
    r.push('/racks');
  }
  return <>
    <div className="card row">
      <div><label>Rack arrival date</label><input type="date" required value={v.rack_date} onChange={e => setV({ ...v, rack_date: e.target.value })} /></div>
      <div><label>RR No.</label><input value={v.rr_no} placeholder={p?.rrNos[0] ?? 'e.g. 5/262013978'} onChange={e => setV({ ...v, rr_no: e.target.value })} /></div>
      <div><label>RR wagon Excel (.xls / .xlsx)</label><input type="file" accept=".xls,.xlsx" onChange={e => rr.pick(e.target.files?.[0] ?? null)} /></div>
      <button className="btn" disabled={busy || (!!rr.file && !p)} onClick={create}>{busy ? 'Creating…' : p ? `Create rack · ${wagons.length} wagons` : 'Create rack'}</button>
      {(err || rr.err) && <span className="bad">{err || rr.err}</span>}
    </div>
 <div className="card"><ProductPicker value={products} onChange={setProducts} defaults={defaults} /></div>
 {p && <>
      <p><b>{wagons.length}</b> SATNA wagons of {p.total} · <b>{p.bags}</b> bags · <b>{fmtN(p.mt)}</b> MT · RR in file: <b>{p.rrNos.join(', ') || '—'}</b>
        {mismatch ? <span className="bad"> ⚠ RR No. entered ({v.rr_no}) differs from the file</span> : null}</p>
      <div className="tw" style={{ maxHeight: 420, overflow: 'auto' }}><table>
        <thead><tr><th>Sl</th><th>Wagon No.</th><th>Type</th><th className="n">Bags</th><th className="n">MT</th><th>Delivery No.</th><th>RR No.</th></tr></thead>
        <tbody>{wagons.map(w => <tr key={w.wagon_no}><td>{w.sl_no}</td><td>{w.wagon_no}</td><td>{w.wagon_type}</td><td className="n">{w.bags}</td><td className="n">{fmtN(w.qty_mt)}</td><td>{w.delivery_no}</td><td>{w.rr_no}</td></tr>)}</tbody></table></div>
    </>}
  </>;
}
