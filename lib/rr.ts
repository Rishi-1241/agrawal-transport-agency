import * as XLSX from 'xlsx';
import { q, sql } from './db';
import { num } from './normalize';

// Our rail-head: only wagons whose DESTINATION contains this (case-insensitive) are imported.
export const OUR_DESTINATION = /satna/i;

export type Wagon = {
  sl_no: number | null; wagon_no: string; wagon_type: string | null; product: string | null; bags: number | null; qty_mt: number | null;
  destination: string; rr_no: string | null; delivery_no: string | null; invoice_no: string | null;
  product_value: number | null; gst: number | null; net_amount: number | null;
};
// Header text (lower-case, spaces squeezed) → column. Matches "WAGON NO", "INV./ RR NO.", "DELIVERY NO." etc.
const HEAD: [RegExp, keyof Wagon][] = [
  [/^sl\.?\s*no/, 'sl_no'], [/^wagon/, 'wagon_no'], [/^type/, 'wagon_type'], [/^product\s*value/, 'product_value'], [/^product/, 'product'],
  [/^bags/, 'bags'], [/^qty/, 'qty_mt'], [/^destination/, 'destination'], [/rr\s*no/, 'rr_no'], [/^delivery/, 'delivery_no'],
  [/^invoice/, 'invoice_no'], [/^gst/, 'gst'], [/^net/, 'net_amount'],
];
const NUMS = new Set<keyof Wagon>(['sl_no', 'bags', 'qty_mt', 'product_value', 'gst', 'net_amount']);
const txt = (v: unknown) => { const s = String(v ?? '').trim(); return s || null; };

// Parses the rake wagon-wise sheet (.xls/.xlsx). RR / invoice cells are only on the first row of each destination group → carried down.
export function parseRR(buf: ArrayBuffer | Buffer) {
  const wb = XLSX.read(buf, { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  const hi = rows.findIndex(r => r.some(c => /^\s*wagon/i.test(String(c))) && r.some(c => /destination/i.test(String(c))));
  if (hi < 0) throw new Error('No "WAGON NO" header found in the file');
  const map = new Map<number, keyof Wagon>();
  rows[hi].forEach((c, i) => { const h = String(c).toLowerCase().replace(/\s+/g, ' ').trim(); const m = HEAD.find(([re]) => re.test(h)); if (m && ![...map.values()].includes(m[1])) map.set(i, m[1]); });
  if (![...map.values()].includes('destination')) throw new Error('No DESTINATION column found');
  const title = rows.slice(0, hi).flat().map(c => String(c).trim()).filter(Boolean).join(' ');
  const all: Wagon[] = []; let lastDest = '', carry: Record<string, string | null> = {};
  for (const r of rows.slice(hi + 1)) {
    const w: any = {};
    for (const [i, k] of map) w[k] = NUMS.has(k) ? num(r[i]) : txt(r[i]);
    if (!w.wagon_no) continue; // totals / blank lines
    w.destination ??= lastDest;
    if (w.destination !== lastDest) { carry = {}; lastDest = w.destination; }
    for (const k of ['rr_no', 'invoice_no']) { if (w[k]) carry[k] = w[k]; else w[k] = carry[k] ?? null; }
    if (w.delivery_no) w.delivery_no = String(w.delivery_no);
    all.push(w as Wagon);
  }
  const ours = all.filter(w => OUR_DESTINATION.test(w.destination));
  const rrNos = [...new Set(ours.map(w => w.rr_no).filter(Boolean))] as string[];
  return { title, total: all.length, wagons: ours, rrNos, bags: ours.reduce((s, w) => s + (w.bags ?? 0), 0), mt: Math.round(ours.reduce((s, w) => s + (w.qty_mt ?? 0), 0) * 1000) / 1000 };
}

// Replaces the rack's wagons with the file's SATNA wagons (keeps existing labourer allotment for the same wagon no.).
export async function saveRR(rackId: number, file: string, p: ReturnType<typeof parseRR>, userRr: string | null) {
  const cols: (keyof Wagon)[] = ['sl_no', 'wagon_no', 'wagon_type', 'product', 'bags', 'qty_mt', 'destination', 'rr_no', 'delivery_no', 'invoice_no', 'product_value', 'gst', 'net_amount'];
  const rec = `x(${cols.map(c => `${c} ${NUMS.has(c) ? (c === 'qty_mt' || c.endsWith('value') || c === 'gst' || c.startsWith('net') ? 'numeric' : 'int') : 'text'}`).join(',')})`;
  const rr = userRr?.trim() || p.rrNos[0] || null;
  const keep = new Map((await q<{ wagon_no: string; labourer_id: number | null }>('select wagon_no, labourer_id from rr_wagons where rack_id=$1', [rackId])).map(k => [k.wagon_no, k.labourer_id]));
  const data = JSON.stringify(p.wagons.map(w => ({ ...w, labourer_id: keep.get(w.wagon_no) ?? null })));
  await sql.transaction([
    sql.query('delete from rr_wagons where rack_id=$1', [rackId]),
    sql.query(`insert into rr_wagons(rack_id,${cols.join(',')},labourer_id) select $1,${cols.map(c => 'x.' + c).join(',')},x.labourer_id
      from jsonb_to_recordset($2::jsonb) as ${rec.slice(0, -1)},labourer_id int) on conflict (rack_id,wagon_no) do nothing`, [rackId, data]),
    sql.query('update racks set rr_file=$2, rr_no=coalesce($3, rr_no), rr_qty_mt=$4, notes=coalesce(notes,$5) where id=$1', [rackId, file, rr, p.mt || null, p.title || null]),
  ]);
  await syncUnloading(rackId);
  return { rr, warning: userRr?.trim() && p.rrNos.length && !p.rrNos.includes(userRr.trim()) ? `RR No. entered (${userRr.trim()}) is not in the file for SATNA (${p.rrNos.join(', ')}).` : null };
}

export { allot } from './calc';

// Unloading bags per labourer = bags of the wagons allotted to them (feeds Labour & Payments).
export async function syncUnloading(rackId: number) {
  await q(`with s as (select labourer_id, sum(coalesce(bags,0))::int b from rr_wagons where rack_id=$1 and labourer_id is not null group by 1),
    z as (update rack_labour set unloading_bags=0 where rack_id=$1 and labourer_id not in (select labourer_id from s))
    insert into rack_labour(rack_id,labourer_id,unloading_bags) select $1,labourer_id,b from s
    on conflict (rack_id,labourer_id) do update set unloading_bags=excluded.unloading_bags`, [rackId]);
 await q('update racks set is_allotted = exists (select 1 from rr_wagons where rack_id=$1 and labourer_id is not null) where id=$1', [rackId]);
}
