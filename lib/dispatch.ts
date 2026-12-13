import { q, masterId } from './db';
import { cfgOf, NUM_COLS, TEXT_COLS, MASTER_FIELDS, ENTRY_SALE_TYPES, DEFAULT_FROM, MAX_BAGS, type Kind } from './config';
import { num, toISODate, cleanName } from './normalize';

export type DispatchInput = {
  rack_id?: number | null; section?: 'RACK' | 'GODOWN'; dispatch_date: string; row_no?: number | null;
  values: Record<string, any>;                       // keyed by field key (see config)
  labour?: { name: string; bags: number; wagon_no?: string | null }[];
};
type Resolver = (kind: Kind, raw: unknown) => Promise<number | null>;

// Insert (id undefined) or update a dispatch row and its labour split in ONE statement (atomic).
export async function saveDispatch(companyId: number, companyCode: string, inp: DispatchInput, id?: number, resolve?: Resolver) {
  const cfg = cfgOf(companyCode);
  const res: Resolver = resolve ?? ((k, r) => masterId(companyId, k, r));
  const v = inp.values;
  const row: Record<string, any> = {
    section: inp.section === 'GODOWN' ? 'GODOWN' : 'RACK', rack_id: inp.section === 'GODOWN' ? null : inp.rack_id ?? null, company_id: companyId, dispatch_date: toISODate(inp.dispatch_date) ?? inp.dispatch_date,
    row_no: inp.row_no ?? null,
  };
  for (const [key, kind] of Object.entries(MASTER_FIELDS)) row[`${key}_id`] = await res(kind, v[key]);
  for (const c of NUM_COLS) { if (c === 'advance' && !('advance' in v)) continue; row[c] = num(v[c]); } // advance is set from the builty, not this form
  for (const c of TEXT_COLS) row[c] = String(v[c] ?? '').trim() || null;
 row.sale_type = ENTRY_SALE_TYPES.includes(String(v.sale_type ?? '').toUpperCase()) ? String(v.sale_type).toUpperCase() : null; // blank stays NULL (no default sale type)
 if (row.section === 'GODOWN') row.chit_no = null; // godown: billty only, no truck chit
 if (row.section === 'RACK' && !row.rack_id) throw new Error('Select a rack');
 if (!row.chit_no && !row.truck_id) throw new Error(row.section === 'GODOWN' ? 'Enter the vehicle no. before saving' : 'Enter the truck chit no. or the truck before saving'); // never store an empty entry
 if ((num(v.bags) ?? 0) > MAX_BAGS) throw new Error(`Qty cannot exceed ${MAX_BAGS} bags`);
 const picked = row.sale_type; // sale type as chosen on the form (before ALL is resolved)
 let stamp = true; // whether a new party should take the chosen sale type
 if (row.sale_type === 'ALL') {
   // 'ALL' is not a real sale type: a DLC with no party is a DLC sale; otherwise use the chosen party's own category.
   // An unmapped party falls back to SOCIETY and is not stamped.
   if (!row.party_id && row.dlc_id) row.sale_type = 'DLC';
   else {
     const cat = row.party_id ? (await q<{ category: string | null }>('select category from masters where id=$1', [row.party_id]))[0]?.category : null;
     row.sale_type = cat === 'SOCIETY' || cat === 'PRIVATE' || cat === 'PG' ? cat : 'SOCIETY';
     if (cat !== 'SOCIETY' && cat !== 'PRIVATE' && cat !== 'PG') stamp = false;
   }
 }
 if (row.sale_type === 'DLC') row.party_id = null; // a DLC sale has no party; PRIVATE has no DLC
 if (row.sale_type === 'PRIVATE') row.dlc_id = null;
 if (row.sale_type === 'PG') row.dlc_id = null; // P/G: party only, no DLC
 if (picked === 'PRIVATE') row.party_id = null; // a PRIVATE sale has no party: Bill To (DMO / dealer) and Ship To are entered instead
 if (picked === 'SOCIETY') row.dlc_id = null; // DLC is not offered for a SOCIETY sale
 if (row.party_id && row.sale_type && row.sale_type !== 'DLC' && stamp) await q('update masters set category=$2 where id=$1 and category is null', [row.party_id, row.sale_type]); // a newly typed party takes the chosen type
 row.from_place = cleanName(row.from_place) || DEFAULT_FROM;
 // Motor malik: stored on the trip, and remembered on the vehicle for next time
 const owner = cleanName(v.owner);
 row.owner_id = owner ? (await q<{ id: number }>('insert into owners(name) values ($1) on conflict (name) do update set name=excluded.name returning id', [owner]))[0].id : null;
 if (row.owner_id && row.truck_id) await q('update masters set owner_id=$2 where id=$1 and owner_id is distinct from $2', [row.truck_id, row.owner_id]);
  await syncMasters(row, v);
  const extra: Record<string, string> = {};
  for (const f of cfg.fields) if (f.extra && String(v[f.key] ?? '').trim()) extra[f.key] = String(v[f.key]).trim();
  row.extra = JSON.stringify(extra);

  const labour: { l: number; b: number; w: string | null }[] = [];
 const rackWagons = row.section === 'RACK' ? new Set((await q<{ wagon_no: string }>('select wagon_no from rr_wagons where rack_id=$1', [row.rack_id])).map(x => x.wagon_no)) : null;
  for (const x of inp.labour ?? []) {
    const b = num(x.bags); if (!b) continue;
    const lid = await res('labourer', x.name); const wn = String(x.wagon_no ?? '').trim();
 if (wn && rackWagons?.size && !rackWagons.has(wn)) throw new Error(`Wagon ${wn} is not on this rake's RR list`);
 if (lid) labour.push({ l: lid, b: Math.round(b), w: String(x.wagon_no ?? '').trim() || null });
  }
  if (id != null && row.row_no == null) delete row.row_no; // an update that keeps row_no must not send it (an unused $n parameter has no type)
 const cols = Object.keys(row);   // note: lr_no / invoice_no are never written here (auto-number / SAP match)
  const params: any[] = cols.map(c => row[c]);
  const lj = params.push(JSON.stringify(labour));
  const ins = `insert into dispatch_labour(dispatch_id,labourer_id,bags,wagon_no) select d.id, x.l, x.b, x.w from d, jsonb_to_recordset($${lj}::jsonb) as x(l int, b int, w text) on conflict (dispatch_id,labourer_id) do update set bags=excluded.bags, wagon_no=excluded.wagon_no`;
  if (id == null) {
    // LR number: atomic per-company counter (no gaps/duplicates under concurrent saves)
    const r = await q<{ id: number; lr_no: number }>(
      `with n as (insert into lr_counters(company_id,last) values ($${cols.indexOf('company_id') + 1},1) on conflict (company_id) do update set last = lr_counters.last + 1 returning last),
       d as (insert into dispatches(${cols.join(',')},lr_no) values (${cols.map((_, i) => `$${i + 1}`).join(',')},(select last from n)) returning id, lr_no), l as (${ins} returning 1) select id, lr_no from d`, params);
    return r[0].id;
  }
  const idp = params.push(id);
  const arr = params.push(labour.map(x => x.l));
  const sets = cols.filter(c => c !== 'row_no' || row.row_no != null).map(c => `${c}=$${cols.indexOf(c) + 1}`).join(',');
  const r = await q<{ id: number }>(
    `with d as (update dispatches set ${sets}, updated_at=now() where id=$${idp} returning id),
     del as (delete from dispatch_labour where dispatch_id=$${idp} and labourer_id <> all($${arr}::int[])),
     l as (${ins} returning 1) select id from d`, params);
  return r[0]?.id;
}

// Auto-maintain Master Data from a saved entry. Fill-if-empty only for slow-changing details (never overwrites what was set
// in Master Data); driver follows the latest trip of the vehicle.
async function syncMasters(row: Record<string, any>, v: Record<string, any>) {
 const rate = num(v.contract_rate) ?? null, unl = num(v.unloading_rate) ?? null, gst = String(v.bill_gstin ?? '').trim().toUpperCase() || null;
 const lead = row.sale_type === 'DLC' ? row.dlc_id : row.party_id; // the buyer master for this sale
 // own freight rate / GSTIN only when there is no DMO to carry them
 if (lead) await q(`update masters set parent_id=coalesce(parent_id,$2::int), unloading_rate=coalesce(unloading_rate,$3::numeric),
 rate=coalesce(rate, case when $2::int is null then $4::numeric end), gstin=coalesce(gstin, case when $2::int is null then $5::text end) where id=$1`, [lead, row.sale_type === 'PG' ? null : row.dmo_id ?? null, unl, rate, gst] /* P/G: the party is not linked to a DMO (no default Bill To) */);
 if (row.dmo_id) await q(`update masters set rate=coalesce(rate,$2::numeric), gstin=coalesce(gstin, case when $4::boolean then $3::text end) where id=$1`, [row.dmo_id, rate, gst, true]); // the Bill To (DMO / dealer) remembers its GSTIN
 if (row.truck_id) await q(`update masters set driver_name=coalesce($2::text,driver_name), driver_mobile=coalesce($3::text,driver_mobile) where id=$1`, [row.truck_id, row.driver_name ?? null, row.driver_mobile ?? null]);
}
