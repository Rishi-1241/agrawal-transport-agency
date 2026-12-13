import { NextResponse } from 'next/server';
import { q, masterId } from '@/lib/db';
import { currentCompany, DISPATCH_SELECT, DISPATCH_JOIN } from '@/lib/queries';
import { buildBuilty, MARKFED_PREFIX, type BuiltyModel } from '@/lib/builty';
import { num, normKey, cleanName } from '@/lib/normalize';
import { SALE_TYPES, DEFAULT_FROM, MAX_BAGS } from '@/lib/config';
import { sectionCodes } from '@/lib/section';
import { mobileDigits, isMobile10 } from '@/lib/mobile';

// Create (or refresh) the billty of one dispatch. The number is assigned once and never changes.
// Advance is entered here (not on the truck chit form); it is also written to the truck chit so bill balances stay in step.
export async function POST(req: Request) {
 try { return await save(req); }
 catch (e: any) { console.error('POST /api/builties', e); return NextResponse.json({ error: e?.message ?? 'Billty save failed' }, { status: 500 }); }
}
async function save(req: Request) {
 const { id: co, cfg } = await currentCompany(); const b = await req.json();
 const [d] = await q(`select ${DISPATCH_SELECT} ${DISPATCH_JOIN} where d.id=$1 and d.company_id=$2`, [b.dispatch_id, co]);
 if (!d) return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
 const m = buildBuilty(cfg, d, '', '', (await sectionCodes(co))[d.section === 'GODOWN' ? 'GODOWN' : 'RACK']);
 const f = b.fields ?? {}; // the edited LR form; anything not sent keeps the value from the truck chit
 const t = (k: 'billTo' | 'billGstin' | 'partyName' | 'motorMalik' | 'doNo' | 'truckNo' | 'productCode' | 'from' | 'to' | 'consignor' | 'shipTo' | 'shipGstin') => { if (typeof f[k] === 'string') m[k] = f[k].trim(); };
 (['billTo', 'billGstin', 'partyName', 'motorMalik', 'doNo', 'truckNo', 'productCode', 'from', 'to', 'consignor', 'shipTo', 'shipGstin'] as const).forEach(t);
  if (typeof f.partyContactNumber === 'string') m.partyContactNumber = mobileDigits(f.partyContactNumber);
 if (m.partyContactNumber && !isMobile10(m.partyContactNumber)) return NextResponse.json({ error: 'Party mobile number must be exactly 10 digits (or leave it empty)' }, { status: 400 });
 if (typeof f.saleType === 'string' && SALE_TYPES.includes(f.saleType)) m.saleType = f.saleType;
 if (m.saleType === 'PRIVATE') m.partyName = m.shipTo; // PRIVATE has no consignee master: the Ship To is the consignee
 if (typeof f.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f.date)) m.date = f.date;
 for (const k of ['bags', 'qtyMt'] as const) if (k in f) { const x = num(f[k]); if (k === 'bags' && x != null && x > MAX_BAGS) return NextResponse.json({ error: `Qty cannot exceed ${MAX_BAGS} bags` }, { status: 400 }); if (x != null && x < 0) return NextResponse.json({ error: 'Qty cannot be negative' }, { status: 400 }); m[k] = x; }
 if ('advance' in f) { const a = num(f.advance); if (a != null && a < 0) return NextResponse.json({ error: 'Advance cannot be negative' }, { status: 400 }); m.advance = a; }
 const v = [m.date, m.billTo, m.billGstin || null, m.partyName || null, m.motorMalik || null, m.doNo || null, m.truckNo || null, m.productCode || null,
 m.advance, m.from || null, m.to || null, m.agencyName, m.agencyPhone, m.agencyAddress, m.bags, m.qtyMt, m.consignor || null, m.shipTo || null, m.driverMobile || null, m.shipGstin || null, m.partyContactNumber || null];
 if ('advance' in f) await q('update dispatches set advance=$2, updated_at=now() where id=$1', [d.id, m.advance]);
 await syncChit(co, d, m, new Set<string>(Array.isArray(b.changed) ? b.changed : []));
 const [ex] = await q<{ id: number }>('select id from builties where dispatch_id=$1', [d.id]);
 if (ex) {
 await q(`update builties set builty_date=$2, consignor_name=$3, consignor_gstin=$4, party_name=$5, motor_malik=$6, do_no=$7, truck_no=$8, product_code=$9,
 advance=$10, from_place=$11, to_place=$12, agency_name=$13, agency_phone=$14, agency_address=$15, bags=$16, qty_mt=$17, consignor=$18, ship_to=$19, driver_mobile=$20, ship_gstin=$21, party_contact_number=$22, updated_at=now() where dispatch_id=$1`, [d.id, ...v]);
 return NextResponse.json({ id: ex.id });
 }
 const [r] = await q<{ id: number }>(
 `with n as (insert into builty_counters(company_id,section,last) values ($1::int,$24::text,1) on conflict (company_id, section) do update set last = builty_counters.last + 1 returning last)
 insert into builties(dispatch_id,company_id,builty_no,builty_date,consignor_name,consignor_gstin,party_name,motor_malik,do_no,truck_no,product_code,advance,from_place,to_place,agency_name,agency_phone,agency_address,bags,qty_mt,consignor,ship_to,driver_mobile,ship_gstin,party_contact_number,section,rack_id)
 select $2::int,$1::int,(select last from n),$3::date,$4::text,$5::text,$6::text,$7::text,$8::text,$9::text,$10::text,$11::numeric,$12::text,$13::text,$14::text,$15::text,$16::text,$17::int,$18::numeric,$19::text,$20::text,$21::text,$22::text,$23::text,$24::text,$25::int returning id`, [co, d.id, ...v, d.section === 'GODOWN' ? 'GODOWN' : 'RACK', d.rack_id ?? null]);
 return NextResponse.json({ id: r.id });
}

// The billty (LR) is the parent of the truck chit: whatever was edited on it is copied to the chit's same columns.
// Only the fields changed in this edit are written, so every other chit column stays as it is.
// Consignee / Bill To go through Master Data like on the chit form (consignee = party, or DLC for a DLC sale).
async function syncChit(co: number, d: Record<string, any>, m: BuiltyModel, ch: Set<string>) {
 const cols = new Map<string, any>(); const has = (k: string) => ch.has(k);
 if (has('date')) cols.set('dispatch_date', m.date);
 const saleChanged = has('saleType') && m.saleType !== d.sale_type; const sale = saleChanged ? m.saleType : d.sale_type;
 if (saleChanged) cols.set('sale_type', sale);
 const reparty = has('partyName') || saleChanged; // a new sale type has its own consignees, so the old one is dropped
 let lead: Record<string, any> | undefined;
 if (reparty && sale === 'PRIVATE') { cols.set('party_id', null); cols.set('dlc_id', null); cols.set('unloading_rate', null); } // PRIVATE: no party master
 else if (reparty) {
  const id = await masterId(co, sale === 'DLC' ? 'dlc' : 'party', has('partyName') ? m.partyName : '');
  cols.set('party_id', sale === 'DLC' ? null : id); cols.set('dlc_id', sale === 'DLC' ? id : null);
  if (id) { lead = (await q('select unloading_rate, rate from masters where id=$1', [id]))[0]; if (sale !== 'DLC') await q('update masters set category=$2 where id=$1 and category is null', [id, sale]); }
  cols.set('unloading_rate', lead?.unloading_rate ?? null);
 }
 if (has('billTo') || reparty) {
  const bt = m.billTo.trim(); let dmoId: number | null = null;
  if (has('billTo') && bt && normKey(bt) !== normKey(m.partyName)) // Bill To = the consignee itself means no separate DMO
   dmoId = (await q(`select id from masters where company_id=$1 and kind='dmo' and (norm=$2 or upper(print_name)=upper($3)) limit 1`, [co, normKey(bt.startsWith(MARKFED_PREFIX) ? bt.slice(MARKFED_PREFIX.length) : bt), bt]))[0]?.id ?? await masterId(co, 'dmo', bt.startsWith(MARKFED_PREFIX) ? bt.slice(MARKFED_PREFIX.length) : bt);
  cols.set('dmo_id', dmoId);
  cols.set('contract_rate', (dmoId ? (await q('select rate from masters where id=$1', [dmoId]))[0]?.rate : lead?.rate) ?? null);
 }
 if (has('billGstin')) cols.set('bill_gstin', m.billGstin.trim().toUpperCase() || null);
 if (has('productCode')) cols.set('product_id', await masterId(co, 'product', m.productCode));
 if (has('truckNo')) cols.set('truck_id', await masterId(co, 'truck', m.truckNo));
 if (has('motorMalik')) {
  const o = cleanName(m.motorMalik);
  const oid = o ? (await q<{ id: number }>('insert into owners(name) values ($1) on conflict (name) do update set name=excluded.name returning id', [o]))[0].id : null;
  cols.set('owner_id', oid);
  const tid = cols.get('truck_id') ?? d.truck_id; if (oid && tid) await q('update masters set owner_id=$2 where id=$1 and owner_id is distinct from $2', [tid, oid]);
 }
 if (has('driverMobile')) cols.set('driver_mobile', m.driverMobile.trim() || null);
 if (has('from')) cols.set('from_place', cleanName(m.from) || DEFAULT_FROM);
 if (has('to')) cols.set('place_id', await masterId(co, 'place', m.to));
 if (has('bags')) cols.set('bags', m.bags);
 if (has('qtyMt')) cols.set('qty_mt', m.qtyMt);
 if (has('consignor') || has('shipTo') || has('shipGstin')) {
  const x: Record<string, string> = { ...(d.extra ?? {}) };
  if (has('consignor')) { if (m.consignor.trim()) x.consignor = m.consignor.trim(); else Reflect.deleteProperty(x, 'consignor'); }
  if (has('shipTo')) { if (m.shipTo.trim()) x.ship_to = m.shipTo.trim(); else Reflect.deleteProperty(x, 'ship_to'); }
 if (has('shipGstin')) { if (m.shipGstin.trim()) x.ship_gstin = m.shipGstin.trim().toUpperCase(); else Reflect.deleteProperty(x, 'ship_gstin'); }
  cols.set('extra', JSON.stringify(x));
 }
 if (!cols.size) return;
 const keys = [...cols.keys()];
 await q(`update dispatches set ${keys.map((k, i) => `${k}=$${i + 2}${k === 'extra' ? '::jsonb' : ''}`).join(',')}, updated_at=now() where id=$1`, [d.id, ...keys.map(k => cols.get(k))]);
}
