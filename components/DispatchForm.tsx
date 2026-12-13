'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Combo from './Combo';
import BuiltySheet from './BuiltySheet';
import type { BuiltyModel } from '@/lib/builty';
import { cfgOf, DEFAULT_FROM, SALE_LABEL, PARTY_LABEL, PG_DEFAULT_PARTY, MAX_BAGS, retiredProduct, type FieldDef } from '@/lib/config';
import { applyRules } from '@/lib/calc';
import { cleanKind, cleanName, normKey, num, toISODate } from '@/lib/normalize';

type Rack = { id: number; label: string; products: string[]; rr_no?: string };
type Initial = { id?: number; rack_id?: number; advance?: string; do_no?: string; has_builty?: boolean; values: Record<string, any>; labour: Record<string, { bags: string; wagon: string }> };
// dd/mm/yyyy for display; the form keeps ISO (yyyy-mm-dd) in vals.dispatch_date
const toDMY = (iso: unknown) => { const s = toISODate(iso) ?? ''; return s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : ''; };
const validISO = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); if (!y || !m || !d) return false; const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCDate() === d && t.getUTCMonth() === m - 1; };
type Combos = { dmo: string | null; place: string | null; n: number; distance: any; rate: any; contract_rate: any }[];

// Entry form lines, top to bottom (field keys). Fields not listed go on the last line (freight). 'labour' is the labour block.
const SECTIONS = [
  { id: 'l1', keys: ['chit_no', 'dispatch_date', 'consignor', 'product', 'from_place'] },
  { id: 'l4', keys: ['truck', 'owner', 'driver_name', 'driver_mobile'] }, // vehicle line: right after the date line, before From
  { id: 'l2', keys: ['sale_type', 'place', 'party', 'party_contact_number', 'dlc', 'dmo', 'bill_gstin', 'ship_to', 'ship_gstin'] },
  { id: 'l3', keys: ['bags', 'qty_mt'] },
  { id: 'labour', keys: [] as string[] },
  { id: 'l6', keys: [] as string[] },
];
const sectionOf = (k: string) => (SECTIONS.find(s => s.keys.includes(k)) ?? SECTIONS[SECTIONS.length - 1]).id;
export default function DispatchForm({ code, racks, initial, section = 'RACK' }: { code: string; racks: Rack[]; initial?: Initial; section?: 'RACK' | 'GODOWN' }) {
  const godown = section === 'GODOWN'; // P/G Godown: no truck chit, rack or wagons (labour is entered without wagon); saving creates the billty directly
  const cfg = cfgOf(code); const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const [rackId, setRackId] = useState<number>(initial?.rack_id ?? racks[0]?.id);
  const [vals, setVals] = useState<Record<string, any>>(initial?.values ?? { dispatch_date: today, from_place: DEFAULT_FROM, sale_type: '', consignor: cfg.billHeader.title });
  const [dateTxt, setDateTxt] = useState(() => toDMY(initial?.values.dispatch_date ?? today));
  const dateRef = useRef<HTMLInputElement>(null); // hidden native date picker, opened by the calendar button
 // Truck Chit No. is mandatory: until it is filled, every other field on the form is locked
 const chitMissing = !godown && !String(vals.chit_no ?? '').trim();
 const chitRef = useRef<HTMLInputElement>(null);
  type LabRow = { name: string; bags: string; wagon: string };
  const [lab, setLab] = useState<LabRow[]>(Object.entries(initial?.labour ?? {}).map(([name, v]) => ({ name, bags: v.bags, wagon: v.wagon })));
  const [masters, setMasters] = useState<Record<string, string[]>>({});
  const [wagons, setWagons] = useState<{ wagon_no: string; labourer: string | null; bags: number | null; used: number; is_allotted?: boolean }[]>([]); // wagons of this rack with their allotted labourer (Wagon allotment)
  // wagons of the selected rack only; ignore a late response for a rack that is no longer selected.
  // Re-read on focus, so an allotment changed on the Wagon allotment page shows up here straight away.
  useEffect(() => {
    let live = true; const load = () => { if (rackId) fetch(`/api/racks/${rackId}/wagons${initial?.id ? `?exclude=${initial.id}` : ''}`).then(r => r.json()).then(w => { if (live) setWagons(Array.isArray(w) ? w : []); }); };
    setWagons([]); load(); window.addEventListener('focus', load);
    return () => { live = false; window.removeEventListener('focus', load); };
  }, [rackId]);
  // a labourer's wagon dropdown lists only the wagons allotted to that labourer in Wagon allotment
  // rake with wagon allotment done → only that labourer's wagons; allotment not done → every wagon of the rake
  const wagonsFor = (name: string) => { if (!wagons.some(w => w.is_allotted)) return wagons.map(w => w.wagon_no); const k = normKey(name); return wagons.filter(w => w.labourer && normKey(w.labourer) === k).map(w => w.wagon_no); };
  const [lr, setLr] = useState({ advance: initial?.advance ?? '', doNo: initial?.do_no ?? '' }); // LR-only fields, saved with the billty
  const [combos, setCombos] = useState<Combos>([]);
  const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
 const [pv, setPv] = useState<BuiltyModel | null>(null); // billty preview built from the (unsaved) form
  const inFlight = useRef(false); // set synchronously on submit, so a double click cannot send two saves
  const first = useRef<HTMLDivElement>(null);
  useEffect(() => { fetch('/api/masters').then(r => r.json()).then(setMasters); }, []);
  useEffect(() => { // editing: remember the saved lookups so only a real change re-maps their details
    if (initial?.values) for (const k of ['truck', 'dmo', 'place', 'dlc', 'driver']) if (initial.values[k === 'driver' ? 'driver_name' : k]) loaded.current[k] = normKey(String(initial.values[k === 'driver' ? 'driver_name' : k]));
    if (initial?.values.party) loadParty(initial.values.party);
  }, []); // eslint-disable-line

  const rateAuto = useRef(true);   // freight rate follows the DMO master until the user types their own
  const set = (k: string, v: any) => (k === 'contract_rate' && (rateAuto.current = false), setVals(p => applyRules(cfg, { ...p, [k]: v }, k)));
  // typing dd/mm/yyyy: digits only, slashes added as you type; a full valid date is stored
  const onDateTyped = (raw: string) => {
    const d = raw.replace(/\D/g, '').slice(0, 8);
    setDateTxt(d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
    if (d.length === 8) { const iso = `${d.slice(4)}-${d.slice(2, 4)}-${d.slice(0, 2)}`; if (validISO(iso)) set('dispatch_date', iso); }
    else if (!d.length) set('dispatch_date', '');
  };
  // Qty (bags) is capped at MAX_BAGS
  const setBags = (raw: string) => {
    const n = num(raw);
    if (n != null && n > MAX_BAGS) { setMsg({ t: `Qty cannot exceed ${MAX_BAGS} bags`, err: true }); return set('bags', String(MAX_BAGS)); }
    set('bags', raw);
  };
  const rackProds = racks.find(r => r.id === rackId)?.products ?? []; // products defined on the selected rack (Rack Management)
 // one product on the rack fixes it; several limit the choice to them
 useEffect(() => { if (rackProds.length === 1) setVals(p => p.product === rackProds[0] ? p : { ...p, product: rackProds[0] }); else if (rackProds.length && !initial?.id) setVals(p => p.product && !rackProds.includes(p.product) ? { ...p, product: '' } : p); }, [rackId]); // eslint-disable-line
 // options per field; retired UREA products are hidden from the product list
  const optsFor = (f: FieldDef): string[] => f.key === 'party'
    ? (vals.sale_type === 'ALL' || vals.sale_type === 'PG' ? masters.party_ALL ?? masters.party ?? [] : masters['party_' + (vals.sale_type || 'SOCIETY')] ?? [])
    : f.master === 'product' ? (rackProds.length ? rackProds : (masters.product ?? []).filter(p => !retiredProduct(p))) : masters[f.master!] ?? [];
  const fillEmpty = (o: Record<string, any>) => setVals(p => {
    let n = { ...p }; const ch: string[] = [];
    for (const [k, v] of Object.entries(o)) if (v != null && (n[k] == null || n[k] === '')) { n[k] = v; ch.push(k); }
    for (const k of ch) n = applyRules(cfg, n, k);
    return n;
  });
  // the user changed the chosen master → its dependent fields are replaced (blank when the new one has no value)
  const overwrite = (o: Record<string, any>) => setVals(p => {
    let n = { ...p }; for (const [k, v] of Object.entries(o)) n[k] = v ?? '';
    for (const k of Object.keys(o)) n = applyRules(cfg, n, k);
    return n;
  });
  // Remembers which value each lookup field was last resolved for: same value → nothing; first pick → fill empty fields;
  // a different value → overwrite what the old one had filled; emptied → clear.
  const loaded = useRef<Record<string, string | undefined>>({});
  const track = (k: string, name: string): 'first' | 'changed' | 'clear' | null => {
    const key = normKey(name), prev = loaded.current[k];
    if (!key) { loaded.current[k] = undefined; return prev ? 'clear' : null; }
    if (prev === key) return null;
    loaded.current[k] = key; return prev === undefined ? 'first' : 'changed';
  };
  const apply = (mode: 'first' | 'changed' | 'clear', o: Record<string, any>) => (mode === 'first' ? fillEmpty(o) : overwrite(o));
  // each sale type has its own party list, so switching clears the party and what came from it
  const changeSale = (t: string) => { setCombos([]); loaded.current.party = loaded.current.dlc = loaded.current.dmo = undefined; setVals(p => ({ ...p, sale_type: t, party: t === 'PG' ? PG_DEFAULT_PARTY : '', dlc: '', dmo: '', bill_gstin: '', unloading_rate: '', ship_to: '', ship_gstin: '' })); if (t === 'PG') loadParty(PG_DEFAULT_PARTY, true); };
  async function loadParty(name: string, pg = vals.sale_type === 'PG') { // P/G: Bill To is not taken from the party's DMO
    const mode = track('party', name); if (!mode) return;
    if (mode === 'clear') { setCombos([]); return overwrite({ dmo: '', bill_gstin: '', unloading_rate: '', contract_rate: '', place: '', distance: '', rate: '' }); }
    const { combos: c, meta: m } = await (await fetch('/api/hints?party=' + encodeURIComponent(name))).json();
    setCombos(c ?? []);
    if (initial?.id && mode === 'first') return; // editing: keep the saved values until the party is actually changed
    // party master links (Master Data → Parties): bill-to, GSTIN, unloading ₹/bag, own freight rate
    apply(mode, { bill_gstin: pg ? m?.gstin : (m?.dmo_gstin ?? m?.gstin), unloading_rate: m?.unloading_rate, ...(m?.dmo ? {} : { contract_rate: m?.party_rate }) });
    if (m?.dmo && !pg) { rateAuto.current = true; apply(mode, { dmo: m.dmo }); loaded.current.dmo = normKey(m.dmo); await fetchDmo(m.dmo, mode !== 'first'); }
    else if (mode === 'changed') overwrite({ dmo: '' });
    const one = c?.length === 1 ? c[0] : null;
    if (mode === 'changed' || one) apply(mode, { place: one?.place, distance: one?.distance, rate: one?.rate, ...(one && !m?.dmo ? { contract_rate: one.contract_rate } : {}) });
  }
  // DLC chosen per entry (any DLC for a society sale). For a DLC sale it is the counterparty: bill-to = its DMO head.
  async function loadDlc(name: string) {
    const mode = track('dlc', name); if (!mode || mode === 'clear') return;
    if (initial?.id && mode === 'first') return;
    const { meta: m } = await (await fetch('/api/hints?dlc=' + encodeURIComponent(name))).json();
    if (vals.sale_type !== 'DLC') return;
    apply(mode, { bill_gstin: m?.dmo_gstin, unloading_rate: m?.unloading_rate });
    if (m?.dmo) { rateAuto.current = true; apply(mode, { dmo: m.dmo }); loaded.current.dmo = normKey(m.dmo); await fetchDmo(m.dmo, mode !== 'first'); }
    else if (mode === 'changed') overwrite({ dmo: '' });
  }
  // vehicle chosen → Motor Malik + last driver from Master Data
  async function loadTruck(name: string) {
    const mode = track('truck', name); if (!mode) return;
    if (mode === 'clear') return overwrite({ owner: '', driver_name: '', driver_mobile: '' });
    if (initial?.id && mode === 'first') return;
    const { truck: t } = await (await fetch('/api/hints?truck=' + encodeURIComponent(name))).json();
    loaded.current.driver = t?.driver_name ? normKey(t.driver_name) : undefined;
    apply(mode, { owner: t?.owner, driver_name: t?.driver_name, driver_mobile: t?.driver_mobile });
  }
  // driver chosen → his last mobile number
  async function loadDriver(name: string) {
    const mode = track('driver', name); if (!mode || mode === 'clear') return;
    if (initial?.id && mode === 'first') return;
    const { mobile } = await (await fetch('/api/hints?driver=' + encodeURIComponent(name))).json();
    apply(mode, { driver_mobile: mobile });
  }
  async function loadPlace(name: string) {
    const mode = track('place', name); if (!mode) return;
    if (mode === 'clear') return overwrite({ distance: '', rate: '' });
    if (initial?.id && mode === 'first') return;
    const { latest } = await (await fetch('/api/hints?place=' + encodeURIComponent(name))).json();
    apply(mode, { distance: latest?.distance, rate: latest?.rate });
  }
  async function fetchDmo(name: string, replace: boolean) {
    const { rate, gstin } = await (await fetch('/api/hints?dmo=' + encodeURIComponent(name))).json();
    if (gstin || replace) setVals(p => ({ ...p, bill_gstin: gstin ?? (replace ? '' : p.bill_gstin) })); // Bill To (DMO / dealer) GSTIN, for every sale type
    if (rate != null || replace) setVals(p => (rateAuto.current || p.contract_rate == null || p.contract_rate === '' ? applyRules(cfg, { ...p, contract_rate: rate ?? '' }, 'contract_rate') : p));
  }
  async function loadDmo(name: string) {
    const mode = track('dmo', name); if (!mode) return;
    if (mode === 'clear') { rateAuto.current = true; return overwrite({ contract_rate: '', bill_gstin: '' }); }
    if (initial?.id && mode === 'first') return;
    if (mode === 'changed') rateAuto.current = true;
    await fetchDmo(name, mode === 'changed');
  }
  const useCombo = (c: Combos[number]) => { if (c.dmo) { rateAuto.current = true; loaded.current.dmo = normKey(c.dmo); fetchDmo(c.dmo, true); } setVals(p => {
    let n: Record<string, any> = { ...p, dmo: c.dmo ?? '', place: c.place ?? '' };
    for (const k of ['distance', 'rate', 'contract_rate']) if ((c as any)[k] != null) n = applyRules(cfg, { ...n, [k]: (c as any)[k] }, k);
    return n;
  }); };

  const labTotal = lab.reduce((s, x) => s + (num(x.bags) ?? 0), 0);
  const bags = num(vals.bags) ?? 0;
  const remaining = Math.max(0, bags - labTotal);
  const addLab = (name = '') => setLab(p => [...p, { name, bags: remaining ? String(remaining) : '', wagon: '' }]);
  const updLab = (i: number, patch: Partial<LabRow>) => setLab(p => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  // bags still free in a wagon = its bags − bags entered on other entries − the other labour rows of this form (skip = this row)
  const wagonLeft = (w: string, skip?: number): number | null => {
    const info = wagons.find(x => x.wagon_no === w); if (!info || info.bags == null) return null;
    return info.bags - info.used - lab.reduce((s, x, j) => (j !== skip && x.wagon === w ? s + (num(x.bags) ?? 0) : s), 0);
  };
  // true only when this labour row asks for more bags than its wagon has left
  const wagonOver = (x: LabRow, i: number) => { const l = x.wagon ? wagonLeft(x.wagon, i) : null; return l != null && (num(x.bags) ?? 0) > l; };
  const quick = (masters.labourer ?? []).filter(n => !lab.some(x => x.name === n)).slice(0, 8);

  async function preview() {
 const dIso = toISODate(vals.dispatch_date);
 if (!godown && chitMissing) return setMsg({ t: 'Please enter Truck Chit No.', err: true });
 if (!dIso || !validISO(dIso)) return setMsg({ t: 'Enter a valid date as dd/mm/yyyy', err: true });
 setBusy(true);
 const r = await fetch('/api/builty-preview', { method: 'POST', body: JSON.stringify({ section, rack_id: godown ? null : rackId, dispatch_id: initial?.id, values: vals }) });
 setBusy(false);
 if (!r.ok) return setMsg({ t: 'Preview failed', err: true });
 setPv((await r.json()).builty);
 }
 async function save(e: React.SyntheticEvent, print = false) {
    e.preventDefault(); if (busy || inFlight.current) return; // a second click while saving is ignored (flag set once the checks pass)
    if (chitMissing) return setMsg({ t: 'Please enter Truck Chit No.', err: true });
    const dIso = toISODate(vals.dispatch_date);
    if (!dIso || !validISO(dIso)) return setMsg({ t: 'Enter a valid date as dd/mm/yyyy', err: true });
    if ((num(vals.bags) ?? 0) > MAX_BAGS) return setMsg({ t: `Qty cannot exceed ${MAX_BAGS} bags`, err: true });
    inFlight.current = true;
    setBusy(true);

    const body = { section, rack_id: godown ? null : rackId, dispatch_date: vals.dispatch_date, values: vals, labour: Object.values(lab.reduce<Record<string, { name: string; bags: number; wagon_no: string | null }>>((m, x) => { const n = cleanName(x.name); if (n && num(x.bags)) m[n] = { name: n, bags: (m[n]?.bags ?? 0) + num(x.bags)!, wagon_no: x.wagon.trim() || m[n]?.wagon_no || null }; return m; }, {})) };
    const r = await fetch(initial?.id ? `/api/dispatches/${initial.id}` : '/api/dispatches', { method: initial?.id ? 'PUT' : 'POST', body: JSON.stringify(body) });
    // stay busy (buttons locked, "Opening billty…") until the billty page has loaded, so the form is not shown idle in between
    if (!r.ok) { setBusy(false); inFlight.current = false; return setMsg({ t: (await r.json()).error ?? 'Save failed', err: true }); }
    const saved = await r.json();
    // Save / Update always creates (or refreshes) the billty from this form, with its LR-only fields
    const br = await fetch('/api/builties', { method: 'POST', body: JSON.stringify({ dispatch_id: saved.id, fields: { advance: lr.advance === '' ? null : lr.advance, doNo: lr.doNo }, changed: [] }) });
    if (!br.ok) { setBusy(false); inFlight.current = false; return setMsg({ t: (await br.json().catch(() => ({}))).error ?? 'Billty save failed (entry was saved)', err: true }); }
    setMsg({ t: print ? 'Saved ✓ opening print…' : 'Saved ✓ opening billty…' });
    return router.push(`/builties/${saved.id}${print ? '?print=1' : ''}`); // billty is created: open it (view / print)
  }
  const labourUi = (<div className="frow">
      <h4 className="fsec-t">Labour <span className={!labTotal || labTotal === bags ? 'mute' : 'bad'} style={{ fontWeight: 400, fontSize: 12 }}>
        {labTotal ? `${labTotal} of ${bags} bags assigned` : 'optional · add one or more labourers with their bags'}</span></h4>
      {lab.map((x, i) => (
        <div key={i} className="labrow" style={godown ? { gridTemplateColumns: 'minmax(160px,260px) 110px auto' } : undefined}>
          <Combo value={x.name} options={masters.labourer ?? []} limit={40} placeholder="Select or type labourer" onChange={v => updLab(i, { name: v })} onBlurValue={v => updLab(i, { name: cleanName(v) })} />
          <input type="number" min="0" placeholder="Bags" value={x.bags} onChange={e => updLab(i, { bags: e.target.value })} />
          {!godown && <Combo value={x.wagon} options={wagonsFor(x.name)} limit={60} placeholder={wagonsFor(x.name).length ? 'Wagon no. (select or type)' : 'No wagon allotted (type)'} onChange={v => updLab(i, { wagon: v })} onBlurValue={v => updLab(i, { wagon: v.trim() })} />}
          <button type="button" className="btn red sm" title="Remove" onClick={() => setLab(p => p.filter((_, j) => j !== i))}>✕</button>
          {!godown && wagonOver(x, i) && <span style={{ gridColumn: '1 / -1', color: '#dc2626', fontSize: 12 }}>Only {Math.max(0, wagonLeft(x.wagon, i) ?? 0)} bags left in wagon {x.wagon}</span>}
        </div>))}
      <div className="chips" style={{ alignItems: 'center' }}>
        <button type="button" className="btn ghost sm" onClick={() => addLab()}>+ Add labourer</button>
        {quick.map(n => <span key={n} className="chip" onClick={() => addLab(n)}>{n}</span>)}
        {remaining > 0 && lab.length > 0 && <span className="mute">{remaining} bags left</span>}
      </div>
      </div>);
  if (!godown && !racks.length) return <div className="card">Create a rack first (Rack Management), then add entries to it.</div>;
  if (pv) return <>
    <div className="no-print"><div className="row" style={{ marginBottom: 8, alignItems: 'center' }}>
      <button type="button" className="btn ghost" onClick={() => setPv(null)}>← Back to edit</button>
      <button type="button" className="btn" disabled={busy} onClick={e => save(e, true)}>{busy ? 'Saving…' : 'Save & Print'}</button>
      <span className="mute">Preview of the billty. The billty number is assigned on save.</span>{msg && <span className="bad">{msg.t}</span>}</div>
      <div style={{ zoom: 0.72 }}><BuiltySheet m={pv} /></div></div>
    <div className="print-only"><BuiltySheet m={pv} /></div></>;
  return (
    <form onSubmit={save}className="card" onKeyDown={e => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') e.preventDefault(); }} /* Enter in a field must not save; only the Save button does */>
      {!godown && <section className="frow"><div className="grid"><div> <label>{cfg.fields.find(f => f.key === 'chit_no')?.label ?? 'Truck Chit No.'} <span className="bad">*</span></label>
        <input ref={chitRef} type="text" value={vals.chit_no ?? ''} onChange={e => set('chit_no', e.target.value)} placeholder="Enter truck chit no."
          style={chitMissing ? { borderColor: '#dc2626' } : undefined} aria-invalid={chitMissing} />
        {chitMissing && <div style={{ color: '#dc2626', fontSize: 12, marginTop: 4 }}>Please enter this field</div>}
      </div></div></section>} {/* everything below is locked (no typing, no clicks) until the truck chit number is entered */}
      <fieldset disabled={chitMissing} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, pointerEvents: chitMissing ? 'none' : undefined }}>
      {!godown && <div className="row" style={{ marginBottom: 12 }}> <div style={{ minWidth: 260 }}><label>Rack</label>
          <select value={rackId} onChange={e => setRackId(+e.target.value)}>{racks.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}</select></div>
        <div style={{ minWidth: 200 }}><label>RR No.</label><input value={racks.find(r => r.id === rackId)?.rr_no ?? ''} disabled placeholder="—" /></div> </div>} {initial?.id && <p className="mute" style={{ margin: '0 0 10px' }}>LR No. <b>{(initial.values as any).lr_no}</b> (auto-generated){(initial.values as any).invoice_no ? <> · Invoice <b>{(initial.values as any).invoice_no}</b> (from SAP)</> : null}</p>}
      <div ref={first}>
        {SECTIONS.map(sec => { if (sec.id === 'labour') return godown ? null : <div key="labour">{labourUi}</div>; const fs = cfg.fields.filter(f => f.key !== 'chit_no' && (!f.show || f.show.includes(vals.sale_type || 'SOCIETY')) && sectionOf(f.key) === sec.id); return !fs.length ? null : <section key={sec.id} className="frow"><div className="grid">{fs.map(f => (
          <div key={f.key} className={f.size === 2 ? 'w2' : ''}>
            <label>{f.key === 'party' ? PARTY_LABEL[vals.sale_type || 'SOCIETY'] : f.label}{f.computed ? ' (auto)' : ''}</label>
            {f.key === 'product' && rackProds.length === 1 ? (
 <input value={rackProds[0]} readOnly style={{ background: '#f1f5f9' }} title="Fixed by the rack's product" />
 ) : f.type === 'combo' ? (
 <Combo value={vals[f.key] ?? ''} options={optsFor(f)}
                onChange={v => set(f.key, v)}
                onPick={v => { if (f.key === 'party') loadParty(v); if (f.key === 'dlc') loadDlc(v); if (f.key === 'place') loadPlace(v); if (f.key === 'dmo') loadDmo(v); if (f.key === 'truck') loadTruck(v); if (f.key === 'driver_name') loadDriver(v); }}
                onBlurValue={v => { const c = f.master === 'owner' || f.master === 'driver' ? cleanName(v) : cleanKind(f.master!, v); if (c !== v) set(f.key, c); if (f.key === 'party') loadParty(c); if (f.key === 'dlc') loadDlc(c); if (f.key === 'place') loadPlace(c); if (f.key === 'dmo') loadDmo(c); if (f.key === 'truck') loadTruck(c); if (f.key === 'driver_name') loadDriver(c); }} />
            ) : f.type === 'select' ? (
              <select value={vals[f.key] ?? ''} onChange={e => f.key === 'sale_type' ? changeSale(e.target.value) : set(f.key, e.target.value)}>{f.key === 'sale_type' && <option value="">— select —</option>}{f.options!.map(o => <option key={o} value={o}>{SALE_LABEL[o] ?? o}</option>)}</select>
            ) : f.type === 'date' ? (
              <div style={{ display: 'flex', gap: 6, position: 'relative' }}>
                <input type="text" inputMode="numeric" placeholder="dd/mm/yyyy" maxLength={10} value={dateTxt} onChange={e => onDateTyped(e.target.value)} required style={{ flex: 1, minWidth: 0 }} />
                {!validISO(toISODate(vals.dispatch_date) ?? '') && <button type="button" className="btn ghost sm" title="Pick from calendar" onClick={() => { const el = dateRef.current; if (!el) return; if (el.showPicker) el.showPicker(); else el.click(); }}>📅</button>}
                <input ref={dateRef} type="date" tabIndex={-1} aria-hidden="true" value={toISODate(vals.dispatch_date) ?? ''}
                  onChange={e => { if (e.target.value) { set('dispatch_date', e.target.value); setDateTxt(toDMY(e.target.value)); } }}
                  style={{ position: 'absolute', right: 0, bottom: 0, width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />
              </div>
            ) : f.key === 'qty_mt' ? (
<input type="text" readOnly value={vals[f.key] == null || vals[f.key] === '' ? '' : (+vals[f.key]).toFixed(3)} style={{ background: '#f1f5f9' }} title="Calculated from bags" />
) : f.key === 'bags' ? (
              <input type="number" step="any" min="0" max={MAX_BAGS} value={vals[f.key] ?? ''} onChange={e => setBags(e.target.value)} />
            ) : (
              <input type={f.type === 'number' ? 'number' : 'text'} step="any"
                value={vals[f.key] ?? ''} onChange={e => set(f.key, e.target.value)}
                {...(f.key === 'from_place' ? { readOnly: true, style: { background: '#f1f5f9' }, title: 'Fixed for data entry' } : {})} />
            )}
          </div>
        ))}</div></section>; })}
      </div>
 <section className="frow"><h4 className="fsec-t">Billty (LR) <span className="mute" style={{ fontWeight: 400, fontSize: 12 }}>optional</span></h4><div className="grid">
 <div><label>Advance (₹)</label><input type="number" min="0" value={lr.advance} onChange={e => setLr(x => ({ ...x, advance: e.target.value }))} /></div>
 <div><label>DO Number</label><input type="text" value={lr.doNo} onChange={e => setLr(x => ({ ...x, doNo: e.target.value }))} placeholder="optional" /></div>
 </div></section>
</fieldset>
<div style={{ marginTop: 16 }} className="row">
        <button type="submit" className="btn" disabled={busy || chitMissing}>{initial?.id ? 'Update' : 'Save'}</button>
        <button type="button" className="btn ghost" disabled={busy || chitMissing} onClick={preview}>Preview Billty</button>
 <button type="button" className="btn ghost" disabled={busy || chitMissing} onClick={e => save(e, true)}>Print</button>
        {initial?.id && <button type="button" className="btn ghost" onClick={() => router.back()}>Cancel</button>}
      </div>
      {msg && <div className={'toast' + (msg.err ? ' err' : '')}>{msg.t}</div>}
    </form>
  );
}
