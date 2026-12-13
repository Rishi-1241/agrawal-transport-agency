import type { BuiltyModel } from '@/lib/builty';
import { fmtDate } from '@/lib/normalize';
import { fmtN, fmtMT } from './format';

// Key details of the billty, shown on screen (Data Entry popup and Billty page) before saving. The printable sheet is BuiltySheet.
export default function BuiltyDetails({ m }: { m: BuiltyModel }) {
 const items: [string, string][] = [
  ['Billty (LR) No.', m.builtyNo === 'PREVIEW' ? 'Assigned on save' : m.builtyNo], ...(m.section === 'GODOWN' ? [] : [['Truck Chit No.', m.chitNo || '—'] as [string, string]]), ['Code', m.sectionCode || '—'], ['Date', m.date ? fmtDate(m.date) : ''], ...(m.section === 'GODOWN' ? [] : [['Rack', m.rack] as [string, string]]),
  ['Bhejne wale ka naam (Bill To)', m.billTo], ['Bill To GSTIN', m.billGstin], ['Party', m.partyName], ['DLC', m.dlc],
  ['Party Mobile', m.partyContactNumber], ['Motor Malik', m.motorMalik], ['Vehicle No.', m.truckNo], ['Product', m.productCode], ['Qty', [m.bags != null ? `${fmtN(m.bags)} bags` : '', m.qtyMt != null ? `${fmtMT(m.qtyMt)} MT` : ''].filter(Boolean).join(' · ')],
  ['From', m.from], ['To', m.to],
 ];
 return <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(230px,1fr))', gap: '10px 18px', marginBottom: 12 }}>
  {items.map(([l, v]) => <div key={l}><div className="mute" style={{ fontSize: 12 }}>{l}</div><div style={{ fontWeight: 600 }}>{v || '—'}</div></div>)}
 </div>;
}
