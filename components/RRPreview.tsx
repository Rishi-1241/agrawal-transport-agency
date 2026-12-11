'use client';
import { useState } from 'react';
import { fmtN } from './format';
type Parsed = { title: string; total: number; wagons: any[]; rrNos: string[]; bags: number; mt: number; error?: string };

// Upload the RR file: parse → preview SATNA rows → caller commits on "Upload". Shared by New Rack and Edit Rack.
export async function uploadRR(rackId: number, file: File, rrNo: string) {
  const fd = new FormData(); fd.append('file', file); fd.append('rr_no', rrNo);
  const x = await (await fetch(`/api/racks/${rackId}/rr`, { method: 'POST', body: fd })).json();
  if (x.error) return { err: true, t: x.error };
  return { err: !!x.warning, t: `${x.wagons} SATNA wagons uploaded · ${x.bags} bags · ${x.mt} MT · RR ${x.rr_no ?? '—'}${x.warning ? ' ⚠ ' + x.warning : ''}` };
}
export function useRRPreview() {
  const [file, setFile] = useState<File | null>(null); const [p, setP] = useState<Parsed | null>(null); const [err, setErr] = useState('');
  async function pick(f: File | null) {
    setFile(f); setP(null); setErr(''); if (!f) return;
    const fd = new FormData(); fd.append('file', f);
    const x: Parsed = await (await fetch('/api/rr-preview', { method: 'POST', body: fd })).json();
    if (x.error) setErr(x.error); else if (!x.wagons.length) setErr(`No SATNA wagons in this file (${x.total} wagons read)`); else setP(x);
  }
  const reset = () => { setFile(null); setP(null); setErr(''); };
  return { file, p, err, pick, reset };
}
export function RRTable({ p, rrNo }: { p: Parsed; rrNo: string }) {
  const mismatch = rrNo.trim() && p.rrNos.length && !p.rrNos.includes(rrNo.trim());
  return <div className="card">
    <p style={{ marginTop: 0 }}><b>Preview</b> — {p.title}<br />
      <b>{p.wagons.length}</b> SATNA wagons of {p.total} · <b>{p.bags}</b> bags · <b>{fmtN(p.mt)}</b> MT · RR in file: <b>{p.rrNos.join(', ') || '—'}</b>
      {mismatch ? <span className="bad"> ⚠ RR No. entered ({rrNo}) differs from the file</span> : null}</p>
    <div className="tw" style={{ maxHeight: 340, overflow: 'auto' }}><table>
      <thead><tr><th>Sl</th><th>Wagon No.</th><th>Type</th><th>Product</th><th className="n">Bags</th><th className="n">MT</th><th>Destination</th><th>RR No.</th><th>Delivery No.</th><th className="n">Net amount</th></tr></thead>
      <tbody>{p.wagons.map(w => <tr key={w.wagon_no}><td>{w.sl_no}</td><td>{w.wagon_no}</td><td>{w.wagon_type}</td><td>{w.product}</td><td className="n">{w.bags}</td><td className="n">{fmtN(w.qty_mt)}</td>
        <td>{w.destination}</td><td>{w.rr_no}</td><td>{w.delivery_no}</td><td className="n">{fmtN(w.net_amount)}</td></tr>)}</tbody></table></div>
  </div>;
}
