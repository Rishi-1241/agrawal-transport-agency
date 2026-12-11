// READ-ONLY check: parse the SAP files in this folder and report how many would match, without writing anything.
import { readdirSync, readFileSync } from 'node:fs';
import { q } from '../lib/db';
import { parseSapFile, matchRows } from '../lib/sap';
const company = process.argv[2] ?? 'CIL';
const [co] = await q('select id from companies where code=$1', [company]);
const all = new Map<string, any>();
for (const f of readdirSync('.').filter(f => f.startsWith('Dispatch Report') && f.endsWith('.xlsx'))) {
  const { rows, range } = await parseSapFile(readFileSync(f)); console.log(f.slice(-32), 'rows', rows.length, 'range', range?.join(' to '));
  for (const r of rows) all.set(r.delivery_no, r);
}
const sap = [...all.values()].map((r, i) => ({ ...r, id: i + 1 }));
const cands = (await q(`select d.id, t.name truck, to_char(d.dispatch_date,'YYYY-MM-DD') date, d.qty_mt, concat_ws(' ', pa.name, dm.name, pl.name) text from dispatches d join masters t on t.id=d.truck_id left join masters pa on pa.id=d.party_id left join masters dm on dm.id=d.dmo_id left join masters pl on pl.id=d.place_id where d.company_id=$1`, [co.id])).map((x: any) => ({ ...x, qty_mt: +x.qty_mt }));
const pairs = matchRows(sap, cands);
const minD = sap.reduce((m, s) => (s.delivery_date && s.delivery_date < m ? s.delivery_date : m), '9999');
const inRange = cands.filter((c: any) => c.date >= minD);
console.log('unique SAP deliveries', sap.length, '| dispatches on/after', minD, ':', inRange.length, '| matched', pairs.length, JSON.stringify(pairs.reduce((m: any, p) => ((m[p.rule] = (m[p.rule] ?? 0) + 1), m), {})));
const matched = new Set(pairs.map(p => p.sap));
console.log('unmatched SAP sample:', sap.filter(s => !matched.has(s.id)).slice(0, 6).map(s => `${s.truck} ${s.delivery_date} ${s.qty_mt} ${s.city}`));
const md = new Set(pairs.map(p => p.dispatch));
console.log('unmatched dispatch sample:', inRange.filter((c: any) => !md.has(c.id)).slice(0, 6).map((c: any) => `${c.truck} ${c.date} ${c.qty_mt}`));
