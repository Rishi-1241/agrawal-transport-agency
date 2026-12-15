'use client';
import { useEffect, useState } from 'react';
import { BUILTY_NOTE, BUILTY_PAYMENT_NOTE, BUILTY_TERMS, type BuiltyModel } from '@/lib/builty';
import { CONTRACTOR, type BuiltyCol } from '@/lib/config';
import { fmtMoney, fmtN, fmtMT } from './format';
import { fmtDate } from '@/lib/normalize';
import { useHindi } from './useHindi';

// Date & time the billty is generated, in IST. Set after mount (no SSR/hydration mismatch) and refreshed right before printing / saving as PDF,
// so the printed stamp is the actual moment of generation.
const stamp = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return `${p.day}-${p.month}-${p.year} ${p.hour === '24' ? '00' : p.hour}:${p.minute}:${p.second} IST`;
};
function useGeneratedAt() {
  const [t, setT] = useState('');
  useEffect(() => { const u = () => setT(stamp()); u(); window.addEventListener('beforeprint', u); return () => window.removeEventListener('beforeprint', u); }, []);
  return t;
}

// Product-table cell: empty values print as a blank cell (keeps the row height), numbers use the column's format.
const cell = (c: BuiltyCol, v: unknown) => {
  if (c.fmt === 'money') return fmtMoney(v as number | null);
  if (c.fmt === 'mt') return fmtMT(v as number | null);
  if (c.fmt === 'int') return fmtN(v as number | null);
  return v == null || v === '' ? ' ' : String(v);
};

// Compact A5 portrait Lorry Receipt (billty), Hindi-first. Freight / hamali are intentionally not part of this document.
export default function BuiltySheet({ m, copy = 'पाने वाले की प्रति' }: { m: BuiltyModel; copy?: string }) {
  // Consignee, Ship To and destination print in Hindi (stored data stays English).
  // Masters' Hindi abbreviation (db) is primary; Google is used only for names the db does not have.
  const dbParty = m.hi?.party[m.partyName], dbShip = m.hi?.party[m.shipTo || m.to], dbTo = m.hi?.place[m.to] ?? m.hi?.party[m.to];
  const { hi: [partyG, shipG, toG], pending } = useHindi([dbParty ? '' : m.partyName, dbShip ? '' : (m.shipTo || m.to), dbTo ? '' : m.to]);
  const partyHi = dbParty || partyG, shipHi = dbShip || shipG, toHi = dbTo || toG;
  const at = useGeneratedAt();
  const priv = m.saleType === 'PRIVATE';
  const godown = m.section === 'GODOWN';
  const initials = m.agencyName.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 3).toUpperCase();
  const id = (hi: string, v: string) => <div className="l5-id"><span>{hi}</span><b>{v || '\u00a0'}</b></div>;
  const row = (hi: string, v: string, gstin?: string) => <div className="l5-r"><span>{hi}</span><div><b>{v || '\u00a0'}</b>{gstin && <small>GSTIN: {gstin}</small>}</div></div>;
  const pair = (h1: string, v1: string, h2: string, v2: string, cls = '') => <div className={`l5-r p ${cls}`}><span>{h1}</span><div><b>{v1 || '\u00a0'}</b></div><em>{h2}</em><div><b>{v2 || '\u00a0'}</b></div></div>;
  const driver = [m.driverName, m.driverMobile].filter(Boolean).join(' ');
  return <div className="bill-wrap" data-hindi-pending={pending || undefined}><div className={`bill lr l5${priv ? ' priv' : ''}`}>
    <div className="l5-top"><span>सतना न्याय क्षेत्र के अधीन</span><span>मूल प्रति · {copy}</span></div>
    <div className="l5-hd">
      <div className="l5-logo"><div>{initials}</div></div>
      <div className="l5-co"><h1>{m.agencyName}</h1><p className="r">{CONTRACTOR.role}</p><p>{m.agencyAddress}</p><p>मोबाइल: {m.agencyPhone}</p><p>GSTIN: {CONTRACTOR.gstin}</p><p><b>लॉरी रसीद (बिल्टी)</b></p></div>
      <div className="l5-ids">
        <div className="l5-lr"><span>एल.आर. क्रमांक</span><strong style={m.builtyNo.length > 14 ? { fontSize: 15 } : undefined}>{m.builtyNo === 'PREVIEW' ? '—' : m.builtyNo || '\u00a0'}</strong></div>
        {id('दिनांक', m.date ? fmtDate(m.date) : '')}{id('ट्रक नं.', m.truckNo)}{!godown && id('ट्रक चिट नं.', m.chitNo)}{id('कोड', m.sectionCode)}
      </div>
    </div>
    {pair('पाने वाले का नाम', partyHi, 'मोबाइल नं.', m.partyContactNumber, 'big')}
    {row('भेजने वाले', m.consignor, m.consignorGstin)}
    {priv ? <>{row('बिल टू', m.billTo, m.billGstin)}{row('शिप टू', shipHi, m.shipGstin)}</>
      : row('डीलर एवं डी.एम.ओ. का नाम', m.billTo, m.billGstin)}
    {pair('ट्रक मालिक का नाम', m.motorMalik, 'ड्राइवर', driver, 'd')}
    <div className="l5-r t"><span>कहाँ से</span><div><b>{m.from || '\u00a0'}</b></div><em>कहाँ तक</em><div><b>{toHi || '\u00a0'}</b></div><em>प्रोडक्ट कोड</em><div><b>{m.productCode || '\u00a0'}</b></div></div>
    <table className="l5-prod">
      <colgroup>{m.cols.map(c => <col key={c.key} style={{ width: `${c.w}%` }} />)}</colgroup>
      <thead><tr>{m.cols.map(c => <th key={c.key}>{c.label}</th>)}</tr></thead>
      <tbody><tr>{m.cols.map(c => <td key={c.key}>{cell(c, m[c.key])}</td>)}</tr></tbody>
    </table>
    <div className="l5-terms"><b>शर्तें</b>{BUILTY_TERMS.map((t, i) => <div key={t}>{i + 1}. {t}</div>)}</div>
    <div className="l5-bot">
      <div className="l5-dec"><p>मैंने उपरोक्त माल अच्छी हालत में एवं सही वजन व बोरी की गिनती कर प्राप्त किया है।</p><p className="n">नोट: {BUILTY_NOTE}</p>
        <div className="l5-un">उतराई चार्ज यहाँ दर्ज करें: ₹ <span /></div>
        <div className="l5-sp" />
        <div className="l5-rcv">पाने वाले के हस्ताक्षर व मोहर</div></div>
      <div className="l5-mid"><div>माल प्राप्ति विवरण</div><div>बोरी कम हुई ..................</div><div>मीट्रिक टन ..................</div><div className="l5-drv">ड्राइवर के हस्ताक्षर</div></div>
      <div className="l5-stamp"><div className="l5-for">For {m.agencyName}</div><div className="l5-ds">{m.agencyName}</div><div className="l5-auth">Authorised Digital Signatory</div><div className="l5-at">Digitally generated: {at || '\u00a0'}</div><div className="l5-pay">{BUILTY_PAYMENT_NOTE}</div></div>
    </div>
  </div></div>;
}
