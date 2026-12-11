import Link from 'next/link';
import { q } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import SapUpload from '@/components/SapUpload';
import { fmtDate } from '@/lib/normalize';
import { fmtN } from '@/components/format';

export default async function Reconcile() {
  const { id, cfg } = await currentCompany();
  let s: any, un: any[];
  try {
    [[s], un] = await Promise.all([
      q(`select (select count(*) from sap_deliveries where company_id=$1)::int sap, (select count(*) from sap_deliveries where company_id=$1 and dispatch_id is not null)::int matched,
         count(*)::int disp, count(*) filter (where invoice_no is not null and invoice_no<>'')::int invoiced from dispatches where company_id=$1`, [id]),
      q(`select delivery_no, invoice_no, truck, to_char(delivery_date,'YYYY-MM-DD') dt, qty_mt, city from sap_deliveries where company_id=$1 and dispatch_id is null order by delivery_date desc, id limit 200`, [id]),
    ]);
  } catch { return <><h2>Invoice Reconciliation</h2><div className="card bad">Database is not updated yet. Run <b>npm run db:migrate</b> once, then reload.</div></>; }
  return <>
    <h2>Invoice Reconciliation — {cfg.name}</h2>
    <p className="mute">Upload the dispatch report(s) downloaded from SAP. Each delivery is matched to a dispatch row by <b>truck number + date + quantity</b>, and the SAP invoice number is written to that row.
      Upload as many reports as you like, in any order, any number of times — a delivery is never counted twice and an existing match never changes. Rows that cannot be matched stay blank.</p>
    <SapUpload company={cfg.name} />
    <div className="stats">
      <div className="stat"><span>SAP deliveries stored</span><b>{s.sap}</b></div>
      <div className="stat"><span>Matched to dispatches</span><b>{s.matched}</b></div>
      <div className="stat"><span>SAP deliveries not matched</span><b>{s.sap - s.matched}</b></div>
      <div className="stat"><span>Dispatch rows with invoice</span><b>{s.invoiced} / {s.disp}</b></div>
    </div>
    <div className="row" style={{ marginBottom: 10 }}><Link className="btn ghost" href="/records?inv=pending">View dispatch rows still without invoice →</Link></div>
    {un.length > 0 && <><h3>SAP deliveries with no matching dispatch row</h3>
      <div className="tw"><table><thead><tr><th>Date</th><th>Truck</th><th className="n">MT</th><th>City</th><th>Invoice</th><th>Delivery no.</th></tr></thead>
        <tbody>{un.map((r: any) => <tr key={r.delivery_no}><td>{fmtDate(r.dt)}</td><td>{r.truck}</td><td className="n">{fmtN(r.qty_mt)}</td><td>{r.city}</td><td>{r.invoice_no}</td><td>{r.delivery_no}</td></tr>)}</tbody></table></div></>}
  </>;
}
