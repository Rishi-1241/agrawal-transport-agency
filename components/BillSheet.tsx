import { CONTRACTOR } from '@/lib/config';
import type { BillModel } from '@/lib/bill';

// The A4 bill. Used by the bill page and by the preview in Data Entry. Labour is stored but never printed.
export default function BillSheet({ m }: { m: BillModel }) {
  return <div className="bill-wrap"><div className="bill">
    <div className="hd"><h1>{m.title}</h1>
      {m.companyGstin && <p>Company GSTIN: {m.companyGstin}</p>}
      <p><b>{CONTRACTOR.role}:</b> {CONTRACTOR.name}, {CONTRACTOR.address}</p>
      <p>Contact: {CONTRACTOR.contact} · GSTIN: {CONTRACTOR.gstin}</p></div>
    <div className="meta"><div><b>Bill No:</b> {m.billNo}<br /><b>Sale Type:</b> {m.saleType}</div>
      <div style={{ textAlign: 'right' }}><b>Date:</b> {m.date}<br /><b>Rack:</b> {m.rack}</div></div>
    <div className="meta">
      <div><b>Bill To:</b> {m.billTo}{m.billGstin && <><br /><b>GSTIN:</b> {m.billGstin}</>}</div>
      <div style={{ textAlign: 'right' }}><b>Ship To:</b> {m.shipTo || '________________'}{m.shipGstin && <><br /><b>GSTIN:</b> {m.shipGstin}</>}{m.shipContact && <><br />Contact: {m.shipContact}</>}</div>
    </div>
    <div className="ttl">TRANSPORT BILL / FREIGHT INVOICE</div>
    <table><tbody>{m.rows.map(([l, val]) => <tr key={l}><td>{l}</td><td>{val}</td></tr>)}</tbody></table>
    <div className="sig"><div>Receiver&apos;s Signature</div><div>For {CONTRACTOR.name}</div></div>
  </div></div>;
}
