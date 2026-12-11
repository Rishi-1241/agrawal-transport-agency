'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { num, fmtDate, cleanName } from '@/lib/normalize';
import { fmtN, fmtMoney } from './format';
import Combo from './Combo';
type Row = { name: string; cost: number; unloading_bags: any; loaded: number };
type Pay = { id: number; name: string; pay_date: string; amount: any; kind: string; note: string | null };

// Per rack: unloading bags per labourer (typed here), loaded bags (from entries), costs from Master Data rates, payments, balance.
export default function LabourEditor({ rackId, kg, rrMt, unloadRate, rows: init, payments }: { rackId: number; kg: number; rrMt: number | null; unloadRate: number; rows: Row[]; payments: Pay[] }) {
  const r = useRouter(); const [rows, setRows] = useState(init); const [saved, setSaved] = useState(true); const [nl, setNl] = useState('');
  const [p, setP] = useState({ name: '', amount: '', kind: 'payment', pay_date: new Date().toISOString().slice(0, 10), note: '' });
  const names = rows.map(x => x.name);
  const paid = (n: string, kind: string) => payments.filter(x => x.name === n && x.kind === kind).reduce((s, x) => s + +x.amount, 0);
  const calc = rows.map(x => { const lc = x.loaded * x.cost, uc = (num(x.unloading_bags) ?? 0) * unloadRate; return { lc, uc, t: lc + uc, paid: paid(x.name, 'payment'), kh: paid(x.name, 'khuraki') }; });
  const sum = (f: (c: typeof calc[0]) => number) => calc.reduce((s, c) => s + f(c), 0);
  const unl = rows.reduce((s, x) => s + (num(x.unloading_bags) ?? 0), 0), ld = rows.reduce((s, x) => s + x.loaded, 0);
  const rrBags = rrMt ? Math.round(rrMt * 1000 / kg) : null;
  const ok = (b: boolean | null) => b == null ? '—' : b ? <span className="ok">✓ matches</span> : <span className="bad">✗ differs</span>;
  const addRow = () => { const n = cleanName(nl); if (n && !names.includes(n)) { setRows(rs => [...rs, { name: n, cost: 0, unloading_bags: 0, loaded: 0 }]); setSaved(false); } setNl(''); };
  return <>
    <div className="card row" style={{ gap: 28 }}>
      <div>Unloaded <b>{unl}</b> bags ({fmtN(unl * kg / 1000)} MT)</div><div>Loaded out <b>{ld}</b> bags ({fmtN(ld * kg / 1000)} MT)</div><div>Remaining <b>{unl - ld}</b></div>
      <div>RR = Unloading: {ok(rrBags ? rrBags === unl : null)}</div><div>Unloading = Loading: {ok(unl ? unl === ld : null)}</div>
    </div>
    <div className="tw"><table>
      <thead><tr><th>Labourer</th><th className="n">Bags unloaded</th><th className="n">Bags loaded</th><th className="n">₹/bag</th><th className="n">Loading cost</th><th className="n">Unloading cost (₹{unloadRate}/bag)</th><th className="n">Total</th><th className="n">Paid</th><th className="n">Khuraki</th><th className="n">Balance</th></tr></thead>
      <tbody>{rows.map((x, i) => <tr key={x.name}><td><b>{x.name}</b></td>
        <td className="n"><input type="number" value={x.unloading_bags} style={{ width: 100, textAlign: 'right' }} onChange={e => { setSaved(false); setRows(rs => rs.map((y, j) => j === i ? { ...y, unloading_bags: e.target.value } : y)); }} /></td>
        <td className="n">{x.loaded}</td><td className="n">{x.cost || <span className="mute">set in Master Data</span>}</td>
        <td className="n">{fmtMoney(calc[i].lc)}</td><td className="n">{fmtMoney(calc[i].uc)}</td><td className="n">{fmtMoney(calc[i].t)}</td><td className="n">{fmtMoney(calc[i].paid)}</td><td className="n">{fmtMoney(calc[i].kh)}</td>
        <td className="n"><b>{fmtMoney(calc[i].t - calc[i].paid)}</b></td></tr>)}
        <tr><td><b>Total</b></td><td className="n"><b>{unl}</b></td><td className="n"><b>{ld}</b></td><td></td><td className="n"><b>{fmtMoney(sum(c => c.lc))}</b></td><td className="n"><b>{fmtMoney(sum(c => c.uc))}</b></td>
          <td className="n"><b>{fmtMoney(sum(c => c.t))}</b></td><td className="n"><b>{fmtMoney(sum(c => c.paid))}</b></td><td className="n"><b>{fmtMoney(sum(c => c.kh))}</b></td><td className="n"><b>{fmtMoney(sum(c => c.t - c.paid))}</b></td></tr></tbody>
    </table></div>
    <div className="row" style={{ margin: '12px 0 20px' }}>
      <div style={{ minWidth: 240 }}><label>Add labourer to this rack</label><Combo value={nl} onChange={setNl} options={names} limit={40} placeholder="Select or type a name" /></div>
      <button type="button" className="btn ghost" onClick={addRow}>+ Add</button>
      <button className="btn" disabled={saved} onClick={async () => { await fetch(`/api/labour/${rackId}`, { method: 'PUT', body: JSON.stringify({ rows }) }); setSaved(true); r.refresh(); }}>Save unloading bags</button>
      <span className="mute">Rates: <Link href="/settings?kind=labourer">Labourers</Link> · <Link href="/settings?kind=settings">Settings</Link></span>
    </div>
    <h3>Payments</h3>
    <form className="card row" onSubmit={async e => { e.preventDefault(); await fetch(`/api/labour/${rackId}`, { method: 'POST', body: JSON.stringify(p) }); setP({ ...p, amount: '', note: '' }); r.refresh(); }}>
      <div style={{ minWidth: 220 }}><label>Labourer</label><Combo value={p.name} onChange={v => setP({ ...p, name: v })} onBlurValue={v => setP(q => ({ ...q, name: cleanName(v) }))} options={names} limit={40} placeholder="Select or type" /></div>
      <div><label>Date</label><input type="date" value={p.pay_date} onChange={e => setP({ ...p, pay_date: e.target.value })} /></div>
      <div><label>Amount</label><input type="number" step="any" required value={p.amount} onChange={e => setP({ ...p, amount: e.target.value })} /></div>
      <div><label>Type</label><select value={p.kind} onChange={e => setP({ ...p, kind: e.target.value })}><option value="payment">Payment</option><option value="khuraki">Khuraki</option></select></div>
      <div style={{ flex: 1 }}><label>Note</label><input value={p.note} onChange={e => setP({ ...p, note: e.target.value })} /></div>
      <button className="btn">Add</button></form>
    {payments.length > 0 && <div className="tw"><table><thead><tr><th>Date</th><th>Labourer</th><th>Type</th><th className="n">Amount</th><th>Note</th><th></th></tr></thead>
      <tbody>{payments.map(x => <tr key={x.id}><td>{fmtDate(x.pay_date)}</td><td>{x.name}</td><td>{x.kind}</td><td className="n">{fmtMoney(x.amount)}</td><td>{x.note}</td>
        <td><button className="btn red sm" onClick={async () => { await fetch(`/api/labour/${rackId}?pid=${x.id}`, { method: 'DELETE' }); r.refresh(); }}>Delete</button></td></tr>)}</tbody></table></div>}
  </>;
}
