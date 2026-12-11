import * as XLSX from 'xlsx';
import { q } from './db';
import { cleanTruck, toISODate, normKey } from './normalize';

export type SapRow = { delivery_no: string; invoice_no: string | null; order_no: string | null; truck: string; delivery_date: string | null; qty_mt: number | null; city: string | null; receiving_plant: string | null; material: string | null };
export type Cand = { id: number; truck: string; date: string; qty_mt: number | null; text: string };
export type Pair = { sap: number; dispatch: number; rule: string };

const val = (v: any) => (v && typeof v === 'object' && !(v instanceof Date) ? ('result' in v ? v.result : v.text ?? null) : v);
const truckKey = (t: string) => cleanTruck(t).replace(/[^A-Z0-9]/g, '');
const day = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;

// Report title carries the range, e.g. "... - 2026-11-01 - 2026-12-04". Used to repair day/month-swapped Excel dates.
export function parseSapSheet(rows: any[][]): { rows: SapRow[]; range: [string, string] | null } {
  const title = String(rows[0]?.[0] ?? ''); const m = title.match(/(\d{4}-\d{2}-\d{2})\s*-\s*(\d{4}-\d{2}-\d{2})/);
  const range: [string, string] | null = m ? [m[1], m[2]] : null;
  const isHdr = (r: any[]) => r.some(c => String(val(c) ?? '').trim().toLowerCase() === 'sap_invoice_number');
  const hi = rows.findIndex(isHdr);
  if (hi < 0) throw new Error('Not a SAP dispatch report (SAP_Invoice_Number column not found)');
  const col: Record<string, number> = {}; rows[hi].forEach((c, i) => { const k = String(val(c) ?? '').trim(); if (k) col[k] = i; });
  const g = (r: any[], k: string) => { const v = val(r[col[k]]); return v == null || v === '' || v === 'undefined' ? null : v; };
  const s = (r: any[], k: string) => (g(r, k) == null ? null : String(g(r, k)));
  const fixDate = (v: any): string | null => {
    if (v instanceof Date) {
      const a = v.toISOString().slice(0, 10), [y, mo, d] = a.split('-'); const sw = `${y}-${d}-${mo}`;
      const inR = (x: string) => !range || (x >= range[0] && x <= range[1]);
      return !inR(a) && +d <= 12 && inR(sw) ? sw : a;       // Excel read "06-11-2026" as 11 June: swap back when that fits the report range
    }
    if (typeof v === 'number' && v > 20000 && v < 80000) return fixDate(new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000));
    return toISODate(v);
  };
  const out: SapRow[] = [];
  for (const r of rows.slice(hi + 1)) {
    const del = g(r, 'SAP_Delivery_Number'); if (!del) continue;
    const raw = g(r, 'Delivered_Qty'); const n = raw == null ? null : parseFloat(String(raw).replace(/,/g, ''));
    out.push({
      delivery_no: String(del), invoice_no: s(r, 'SAP_Invoice_Number'), order_no: s(r, 'SFDC_Order_Number__c'),
      truck: cleanTruck(g(r, 'TruckNumber')), delivery_date: fixDate(g(r, 'SAP_Delivery_Creation_Date')),
      qty_mt: n == null || !isFinite(n) ? null : Math.round((n >= 1000 ? n / 1000 : n) * 1000) / 1000,   // SAP mixes kg (25200) and MT (25.2)
      city: s(r, 'Receiving_Plant_City')?.trim().toUpperCase() ?? null, receiving_plant: s(r, 'Receiving_Plant_Name'), material: s(r, 'Material'),
    });
  }
  return { rows: out, range };
}
// Reads .xlsx, .xls or .csv; uses the first sheet that contains the SAP header row.
export async function parseSapFile(buf: ArrayBuffer | Buffer) {
  const wb = XLSX.read(new Uint8Array(buf as ArrayBuffer), { type: 'array', cellDates: false });
  let lastErr = new Error('Not a SAP dispatch report (SAP_Invoice_Number column not found)');
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false });
    try { return parseSapSheet(rows); } catch (e: any) { lastErr = e; }
  }
  throw lastErr;
}

// Deterministic one-to-one matching. Tier 1: truck + same date + same qty. Tier 2: truck + same qty, date within ±3 days.
// Among several candidates prefer the closest date, then a city match in party/DMO/place text, then the lowest id.
export function matchRows(sap: (SapRow & { id: number })[], cands: Cand[]): Pair[] {
  const byTruck = new Map<string, Cand[]>();
  for (const c of cands) { const k = truckKey(c.truck); if (!byTruck.has(k)) byTruck.set(k, []); byTruck.get(k)!.push(c); }
  const used = new Set<number>(), done = new Set<number>(), pairs: Pair[] = [];
  const order = sap.filter(s => s.truck && s.delivery_date && s.qty_mt != null)
    .sort((a, b) => a.delivery_date!.localeCompare(b.delivery_date!) || +a.delivery_no - +b.delivery_no || a.id - b.id);
  for (const [rule, maxDiff] of [['truck+date+qty', 0], ['truck+qty (±3 days)', 3]] as const) {
    for (const s of order) {
      if (done.has(s.id)) continue;
      const city = s.city ? normKey(s.city) : '';
      let best: Cand | null = null, bk: number[] = [];
      for (const c of byTruck.get(truckKey(s.truck)) ?? []) {
        if (used.has(c.id) || c.qty_mt == null || Math.abs(c.qty_mt - s.qty_mt!) > 0.0015) continue;
        const dd = Math.abs(day(c.date) - day(s.delivery_date!)); if (dd > maxDiff) continue;
        const k = [dd, city && normKey(c.text).includes(city) ? 0 : 1, c.id];
        if (!best || k[0] < bk[0] || (k[0] === bk[0] && (k[1] < bk[1] || (k[1] === bk[1] && k[2] < bk[2])))) { best = c; bk = k; }
      }
      if (best) { used.add(best.id); done.add(s.id); pairs.push({ sap: s.id, dispatch: best.id, rule }); }
    }
  }
  return pairs;
}

export async function loadCandidates(companyId: number): Promise<Cand[]> {
  const r = await q(`select d.id, t.name truck, to_char(d.dispatch_date,'YYYY-MM-DD') date, d.qty_mt, concat_ws(' ', pa.name, dl.name, dm.name, pl.name) text
    from dispatches d join masters t on t.id=d.truck_id left join masters pa on pa.id=d.party_id left join masters dl on dl.id=d.dlc_id left join masters dm on dm.id=d.dmo_id left join masters pl on pl.id=d.place_id
    where d.company_id=$1 and not exists (select 1 from sap_deliveries s where s.dispatch_id=d.id)`, [companyId]);
  return r.map((x: any) => ({ ...x, qty_mt: x.qty_mt == null ? null : +x.qty_mt }));
}

// Store uploaded rows (idempotent: unique per delivery number), then match every still-unmatched delivery against every unclaimed dispatch.
export async function storeAndMatch(companyId: number, files: { name: string; rows: SapRow[] }[]) {
  const per: { name: string; rows: number; added: number; known: number }[] = [];
  for (const f of files) {
    const res = await q<{ ins: boolean }>(`insert into sap_deliveries(company_id,delivery_no,invoice_no,order_no,truck,delivery_date,qty_mt,city,receiving_plant,material,source_file)
      select $1,x.delivery_no,x.invoice_no,x.order_no,x.truck,x.delivery_date::date,x.qty_mt,x.city,x.receiving_plant,x.material,$3
      from jsonb_to_recordset($2::jsonb) as x(delivery_no text,invoice_no text,order_no text,truck text,delivery_date text,qty_mt numeric,city text,receiving_plant text,material text)
      on conflict (company_id,delivery_no) do update set invoice_no=excluded.invoice_no, truck=excluded.truck, delivery_date=excluded.delivery_date, qty_mt=excluded.qty_mt, city=excluded.city
      returning (xmax = 0) as ins`, [companyId, JSON.stringify(f.rows), f.name]);
    const added = res.filter(r => r.ins).length; per.push({ name: f.name, rows: f.rows.length, added, known: f.rows.length - added });
  }
  // an invoice number corrected in a later report flows through to dispatches that are already matched
  await q(`update dispatches d set invoice_no=s.invoice_no from sap_deliveries s where s.dispatch_id=d.id and s.company_id=$1 and d.invoice_no is distinct from s.invoice_no`, [companyId]);
  const sap = (await q(`select id, delivery_no, invoice_no, order_no, truck, to_char(delivery_date,'YYYY-MM-DD') delivery_date, qty_mt, city from sap_deliveries where company_id=$1 and dispatch_id is null`, [companyId]))
    .map((s: any) => ({ ...s, qty_mt: s.qty_mt == null ? null : +s.qty_mt }));
  const pairs = matchRows(sap, await loadCandidates(companyId));
  if (pairs.length) await q(`with m as (select * from jsonb_to_recordset($1::jsonb) as x(sap bigint, dispatch bigint, rule text)),
      u as (update sap_deliveries s set dispatch_id=m.dispatch, match_rule=m.rule from m where s.id=m.sap returning s.dispatch_id, s.invoice_no)
      update dispatches d set invoice_no=u.invoice_no from u where d.id=u.dispatch_id`, [JSON.stringify(pairs)]);
  return { per, matched: pairs.length };
}
