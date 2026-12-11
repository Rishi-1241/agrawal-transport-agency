import { BUILTY_NOTE, BUILTY_TERMS, type BuiltyModel } from '@/lib/builty';
import { CONTRACTOR } from '@/lib/config';
import { fmtMoney, fmtN } from './format';
import { fmtDate } from '@/lib/normalize';

// Formal A4 Lorry Receipt (builty). Reuses the .bill page frame, with .lr styles for the boxed layout.
export default function BuiltySheet({ m }: { m: BuiltyModel }) {
  const box = (title: string, name: string, ...sub: string[]) => <div className="lr-box"><div className="lr-bt">{title}</div>
    <div className="lr-bv" style={name.length > 48 ? { fontSize: 12 } : undefined}>{name || '\u00a0'}{sub.filter(Boolean).map((t, i) => <small key={i}>{t}</small>)}</div></div>;
  const priv = m.saleType === 'PRIVATE';
  const dmo = [m.billTo && `DMO: ${m.billTo}`, m.billGstin && `GSTIN: ${m.billGstin}`];
  const cell = (l: string, v: string) => <div className="lr-cell"><span>{l}</span><b>{v || ' '}</b></div>;
  return <div className="bill-wrap"><div className="bill lr">
    <div className="lr-top"><span>Subject to Satna Jurisdiction</span><span>Original / Consignee Copy</span></div>
    <div className="lr-hd"><h1>{m.agencyName}</h1>
      <p>{CONTRACTOR.role}</p><p>{m.agencyAddress}</p><p>Mobile: {m.agencyPhone} · GSTIN: {CONTRACTOR.gstin}</p></div>
    <div className="lr-title">LORRY RECEIPT (BUILTY)</div>
    <div className="lr-grid g3">
      {cell('LR No.', m.builtyNo)}{cell('Date', m.date ? fmtDate(m.date) : '')}{cell('Truck Chit No.', m.chitNo)}
      {cell('Truck Number', m.truckNo)}{cell('Driver Mobile', m.driverMobile)}{cell('Motor Malik', m.motorMalik)}
    </div>
    <div className="lr-grid g2">
      {box('Consignor', m.consignor, m.consignorGstin && `GSTIN: ${m.consignorGstin}`)}
      {priv ? box('Consignee', m.partyName) : box('Consignee', m.partyName, ...dmo as string[])}
      {priv && box('Bill To', m.billTo, m.billGstin && `GSTIN: ${m.billGstin}`)}{priv && box('Ship To', m.shipTo || m.to, m.shipGstin && `GSTIN: ${m.shipGstin}`)}
    </div>
    <div className="lr-grid g2">{cell('From', m.from)}{cell('To', m.to)}</div>
    <table className="lr-tbl">
      <thead><tr><th>DO Number</th><th>Product Code</th><th>Qty (Bags)</th><th>Qty (MT)</th><th>Advance (₹)</th></tr></thead>
      <tbody><tr><td>{m.doNo}</td><td>{m.productCode}</td><td>{m.bags != null ? fmtN(m.bags) : ''}</td><td>{m.qtyMt != null ? fmtN(m.qtyMt) : ''}</td><td>{m.advance == null ? '' : fmtMoney(m.advance)}</td></tr></tbody>
    </table>
    <div className="lr-terms"><div className="lr-bt">शर्तें / Terms &amp; Conditions</div><ol>{BUILTY_TERMS.map(t => <li key={t}>{t}</li>)}</ol></div>
    <p className="lr-note">नोट: {BUILTY_NOTE}</p>
    <div className="lr-sig"><div>Receiver&apos;s Signature &amp; Stamp</div><div>For {m.agencyName}</div></div>
  </div></div>;
}
