'use client';
import { useEffect, useRef, useState } from 'react';
import { type BuiltyModel } from '@/lib/builty';
import { SALE_TYPES, SALE_LABEL, PG_DEFAULT_PARTY } from '@/lib/config';
import { normKey } from '@/lib/normalize';
import BuiltySheet from './BuiltySheet';
import Combo from './Combo';

type Editable = 'date' | 'saleType' | 'billTo' | 'billGstin' | 'partyName' | 'motorMalik' | 'doNo' | 'truckNo' | 'productCode' | 'advance' | 'from' | 'to' | 'consignor' | 'shipTo' | 'shipGstin' | 'partyContactNumber';
// One place that defines the billty form. Add / reorder a field here and it appears everywhere.
// digits: mobile-style field, keeps digits only (10 digits, checked on save)
const FIELDS: Record<string, { label: string; type?: 'text' | 'date' | 'number'; wide?: boolean; ph?: string; priv?: boolean; digits?: boolean }> = {
  consignor: { label: 'Consignor', wide: true }, saleType: { label: 'Sale Type' }, partyName: { label: 'Consignee (Party Name)', wide: true },
  billTo: { label: 'Bill To', wide: true }, billGstin: { label: 'Bill To GSTIN' }, shipTo: { label: 'Ship To', wide: true, priv: true }, shipGstin: { label: 'Ship To GSTIN', priv: true },
  productCode: { label: 'Product Code' },
  truckNo: { label: 'Truck Number' }, partyContactNumber: { label: 'Party Mobile No. (optional)', ph: '10 digits', digits: true }, motorMalik: { label: 'Motor Malik' }, from: { label: 'From' }, to: { label: 'To' },
  advance: { label: 'Advance (₹)', type: 'number' }, doNo: { label: 'DO Number (optional)', ph: 'optional' },
};
// Lines of the form, top to bottom. 'bags' / 'qtyMt' are the linked quantity inputs.
const LINES: string[][] = [
  ['consignor', 'saleType', 'partyName', 'shipTo', 'shipGstin', 'billTo', 'billGstin'], ['productCode', 'bags', 'qtyMt'],
  ['truckNo', 'motorMalik', 'from', 'to'], ['partyContactNumber', 'advance', 'doNo'],
];

// Fields that offer the same Master Data dropdown as the truck chit form
const MASTER_OF: Record<string, string> = { billTo: 'dmo_print', productCode: 'product', truckNo: 'truck', to: 'place', motorMalik: 'owner' };

// Billty (LR) data form: auto-filled from the truck chit, every field editable. "Preview" shows the printable billty; nothing is printed or saved until you choose.
// `printable` also renders a hidden print copy so the browser's Print works on the page.
export default function BuiltyForm({ m, onChange, printable = false, actions }: { m: BuiltyModel; onChange: (p: Partial<BuiltyModel>) => void; printable?: boolean; actions?: React.ReactNode }) {
 const [pv, setPv] = useState(false);
 const [masters, setMasters] = useState<Record<string, string[]>>({});
 useEffect(() => { fetch('/api/masters').then(r => r.json()).then(setMasters); }, []);
 // a field's share of its line follows its content: the longer of the typed text and the label (plus room for the dropdown arrow)
 const span = (k: string) => Math.max(String(k === 'saleType' ? SALE_LABEL[m.saleType] ?? m.saleType : k === 'bags' ? m.bags : k === 'qtyMt' ? m.qtyMt : m[k as Editable] ?? '').length, (FIELDS[k]?.label ?? k).length, 8) + 5;
 const lastParty = useRef(normKey(m.partyName)); // consignee the Bill To was last mapped for
 const consigneeOpts = m.saleType === 'DLC' ? masters.dlc ?? [] : m.saleType === 'PG' ? masters.party_ALL ?? [] : masters['party_' + (m.saleType || 'SOCIETY')] ?? [];
 // sale type has its own consignee list → clear the consignee and what was mapped from it
 const changeSale = (t: string) => {
 lastParty.current = '';
 // P/G: party only, defaults to BUFFER GODOWN SATNA, and no Ship To
 onChange({ saleType: t, partyName: t === 'PG' ? PG_DEFAULT_PARTY : '', billTo: '', billGstin: '', ...(t === 'PG' ? { shipTo: '', shipGstin: '' } : {}) });
 if (t === 'PG') mapConsignee(PG_DEFAULT_PARTY, true);
 };
 // consignee chosen → Bill To (its DMO, else itself), GSTIN and destination follow from Master Data, as on the truck chit
 const mapConsignee = async (name: string, pg = m.saleType === 'PG') => { // P/G: Bill To is not taken from the party's DMO
 const n = name.trim(), key = normKey(n); if (key === lastParty.current) return; lastParty.current = key;
 if (!n) return onChange({ billTo: '', billGstin: '' });
 const dlc = m.saleType === 'DLC';
 const { combos, meta } = await (await fetch(`/api/hints?${dlc ? 'dlc' : 'party'}=` + encodeURIComponent(n))).json();
 const one = !dlc && combos?.length === 1 ? combos[0] : null;
 onChange({ billTo: (pg ? '' : meta?.dmo_print || meta?.dmo) || n, billGstin: (pg ? meta?.gstin : (meta?.dmo_gstin ?? meta?.gstin)) ?? '',...(one?.place ? { to: one.place } : {}) });
 };
 const ro = (label: string, v: string) => <div><label>{label}</label><input value={v} disabled /></div>;
 return <>
 {pv ? <div className="no-print">
 <div className="row" style={{ marginBottom: 8 }}><button type="button" className="btn ghost" onClick={() => setPv(false)}>← Back to edit</button><span className="mute">Preview of the printable billty</span></div>
 <div style={{ zoom: 0.72 }}><div className="l5-pair"><div className="l5-half"><BuiltySheet m={m} /></div><div className="l5-cut" /><div className="l5-half"><BuiltySheet m={m} copy="पावती की प्रति" /></div></div></div>
 </div> : <div className="card no-print">
 <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))', gap: '12px 16px' }}>
 {ro('Billty (LR) No.', m.builtyNo === 'PREVIEW' ? 'Assigned on save' : m.builtyNo)}
 {m.section !== 'GODOWN' && ro('Truck Chit No.', m.chitNo || '—')}{ro('Code', m.sectionCode || '—')}
 <div><label>Date {m.section === 'GODOWN' ? '' : '(default: truck chit date)'}</label><input type="date" value={m.date} onChange={e => onChange({ date: e.target.value })} /></div>
 </div>
 {LINES.map((ln, i) => { const vis = ln.filter(k => !(FIELDS[k]?.priv && m.saleType !== 'PRIVATE' && !m.shipTo) && !(k === 'partyName' && m.saleType === 'PRIVATE')); // PRIVATE: the Ship To is the consignee
 return <div key={i} style={{ display: 'grid', gridTemplateColumns: vis.map(k => `minmax(0, ${span(k)}fr)`).join(' '), gap: '8px 16px', marginTop: 14 }}>
 {vis.map(k => {
 if (k === 'bags') return <div key={k} ><label>Qty (Bags)</label><input type="number" min="0" value={m.bags ?? ''} onChange={e => { const b = e.target.value === '' ? null : +e.target.value; onChange({ bags: b, qtyMt: b == null ? null : Math.round(b * m.kgPerBag) / 1000 }); }} /></div>;
 if (k === 'qtyMt') return <div key={k} ><label>Qty (MT)</label><input type="number" min="0" step="0.001" value={m.qtyMt ?? ''} onChange={e => { const t = e.target.value === '' ? null : +e.target.value; onChange({ qtyMt: t, bags: t == null ? null : Math.round((t * 1000) / m.kgPerBag) }); }} /></div>;
 const f = FIELDS[k]; if (k === 'saleType') return <div key={k} ><label>Sale Type</label><select value={m.saleType} onChange={e => changeSale(e.target.value)}>{SALE_TYPES.map(o => <option key={o} value={o}>{SALE_LABEL[o] ?? o}</option>)}</select></div>;
 if (f.priv && m.saleType !== 'PRIVATE' && !m.shipTo) return null;
 return <div key={k} ><label>{f.label}</label>
 {k === 'partyName' ? <Combo value={m.partyName} options={consigneeOpts} onChange={v => onChange({ partyName: v })} onPick={mapConsignee} onBlurValue={mapConsignee} />
 : MASTER_OF[k] ? <Combo value={m[k as Editable] as string} options={masters[MASTER_OF[k]] ?? []} onChange={v => onChange({ [k]: v })} />
 : f.type === 'number'
 ? <input type="number" min="0" value={m.advance ?? ''} onChange={e => onChange({ advance: e.target.value === '' ? null : +e.target.value })} />
 : <input type="text" inputMode={f.digits ? 'numeric' : undefined} placeholder={f.ph} value={m[k as Editable] as string} onChange={e => onChange({ [k]: f.digits ? e.target.value.replace(/\D/g, '') : e.target.value })} />}
 </div>;
 })}
 </div>; })}
 <div className="row" style={{ marginTop: 12 }}><button type="button" className="btn ghost" onClick={() => setPv(true)}>Preview billty</button>{actions}</div>
 </div>}
 {printable && <div className="print-only l5-pair"><style>{`@media print{@page{size:A4 portrait;margin:0}}`}</style><div className="l5-half"><BuiltySheet m={m} /></div><div className="l5-cut" /><div className="l5-half"><BuiltySheet m={m} copy="पावती की प्रति" /></div></div>}
 </>;
}
