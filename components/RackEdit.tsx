'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useRRPreview, uploadRR } from './RRPreview';
import ProductPicker from './ProductPicker';
type R = { id: number; rack_date: string; rr_no: string; products: string[] };
// Edit a rack: date, RR No., re-upload the RR file (replaces its wagons, keeps allotment per wagon no.), delete.
export default function RackEdit({ rack }: { rack: R }) {
  const r = useRouter(); const [v, setV] = useState(rack); const [products, setProducts] = useState(rack.products); const [open, setOpen] = useState(false); const rr = useRRPreview(); const [msg, setMsg] = useState('');
  if (!open) return <button className="btn ghost" onClick={() => setOpen(true)}>Edit rack</button>;
  return <div className="card row">
    <div><label>Rack arrival date</label><input type="date" value={v.rack_date} onChange={e => setV({ ...v, rack_date: e.target.value })} /></div>
    <div><label>RR No.</label><input value={v.rr_no} onChange={e => setV({ ...v, rr_no: e.target.value })} /></div>
    <button className="btn" onClick={async () => { await fetch(`/api/racks/${rack.id}`, { method: 'PATCH', body: JSON.stringify({ rack_date: v.rack_date, rr_no: v.rr_no, products }) }); setOpen(false); r.refresh(); }}>Save</button>
    <div style={{ flexBasis: '100%' }}><ProductPicker value={products} onChange={setProducts} /></div>
 <div><label>Replace RR Excel</label><input type="file" accept=".xls,.xlsx" onChange={e => rr.pick(e.target.files?.[0] ?? null)} /></div>
    {rr.p && <button className="btn" onClick={async () => { const m = await uploadRR(rack.id, rr.file!, v.rr_no); setMsg(m.t); rr.reset(); r.refresh(); }}>Upload {rr.p.wagons.length} wagons</button>}
    <button className="btn red" onClick={async () => { if (confirm('Delete this rack and ALL its records, wagons and labour?')) { await fetch(`/api/racks/${rack.id}`, { method: 'DELETE' }); r.push('/racks'); } }}>Delete rack</button>
    {(rr.err || msg) && <span className={rr.err ? 'bad' : 'ok'}>{rr.err || msg}</span>}
  </div>;
}
