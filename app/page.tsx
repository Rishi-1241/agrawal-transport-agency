import Link from 'next/link';
import { q } from '@/lib/db';
import { currentCompany, CALC } from '@/lib/queries';
import { fmtDate } from '@/lib/normalize';
import { fmtN, fmtMT, fmtMoney } from '@/components/format';
import { stockOf } from '@/lib/calc';
export default async function Dashboard() {
  const { id, cfg } = await currentCompany();
  const [[s], recent] = await Promise.all([
    q(`select (select count(*) from racks where company_id=$1)::int racks, count(*)::int rows, coalesce(sum(d.qty_mt),0) mt, sum(${CALC.balance}) balance,
         count(*) filter (where d.invoice_no is null or d.invoice_no='')::int pending
       from dispatches d join companies c on c.id=d.company_id left join masters dm on dm.id=d.dmo_id left join masters pa on pa.id=d.party_id left join masters dl on dl.id=d.dlc_id where d.company_id=$1 and d.section='RACK'`, [id]),
    q(`select r.id, r.seq, to_char(r.rack_date,'YYYY-MM-DD') rack_date, count(d.id)::int n, coalesce(sum(d.bags),0)::int bags, coalesce(sum(d.qty_mt),0) mt, r.rr_qty_mt, (select sum(bags)::int from rr_wagons w where w.rack_id=r.id) wag_bags
       from racks r left join dispatches d on d.rack_id=r.id where r.company_id=$1 group by r.id order by r.rack_date desc, r.seq desc limit 6`, [id]),
  ]);
  return <>
    <h2>Dashboard — {cfg.name}</h2>
    <div className="stats">
      <div className="stat"><span>Racks</span><b>{s.racks}</b></div><div className="stat"><span>Dispatch rows</span><b>{s.rows}</b></div>
      <div className="stat"><span>Quantity (MT)</span><b>{fmtMT(s.mt)}</b></div>
      <div className="stat"><span>Remaining balance</span><b>{s.balance == null ? '—' : fmtMoney(s.balance)}</b></div>
      <Link href="/records?inv=pending" style={{ textDecoration: 'none', color: 'inherit' }}><div className="stat"><span>Invoice pending</span><b>{s.pending}</b></div></Link></div>
    <div className="row" style={{ marginBottom: 16 }}><Link className="btn" href="/entry">+ New entry</Link><Link className="btn ghost" href="/reconcile">Upload SAP report</Link></div>
    <h3>Recent racks</h3>
    <div className="tw"><table><thead><tr><th>Rack arrival</th><th className="n">Incoming bags</th><th className="n">Outgoing bags</th><th className="n">Remaining bags</th></tr></thead>
      <tbody>{recent.map((r: any) => <tr key={r.id}><td><Link href={`/racks/${r.id}`}>{fmtDate(r.rack_date)}{r.seq > 1 ? ` #${r.seq}` : ''}</Link></td><td className="n">{stockOf(r.wag_bags, r.rr_qty_mt, r.bags, cfg.kgPerBag).incoming ?? '—'}</td><td className="n">{r.bags}</td><td className="n"><b>{stockOf(r.wag_bags, r.rr_qty_mt, r.bags, cfg.kgPerBag).remaining ?? '—'}</b></td></tr>)}</tbody></table></div>
  </>;
}
