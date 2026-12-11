// Imports existing Excel racks: `npm run import` (idempotent: a rack that already exists is skipped).
import ExcelJS from 'exceljs';
import { readdirSync, readFileSync } from 'node:fs';
import { q, masterId } from '../lib/db';
import { cfgOf, type Kind } from '../lib/config';
import { fillMissing } from '../lib/calc';
import { saveDispatch } from '../lib/dispatch';
import { normKey, cleanKind, toISODate, num } from '../lib/normalize';

const ALIAS: Record<string, string> = {
  'truck chit no.': 'chit_no', 'truck no.': 'truck', 'date': 'dispatch_date', 'product': 'product', 'party name': 'party',
  'satna dmo': 'dmo', 'dmo': 'dmo', 'place': 'place', 'qty in bags': 'bags', 'qty in mt': 'qty_mt', 'distance': 'distance',
  'rate': 'rate', 'paid rate': 'freight', 'contract rate': 'contract_rate', 'amount': 'amount', 'lr no.': 'lr_no',
  'adv': 'advance', 'advance': 'advance', 'invoice no.': 'invoice_no', 'invoice no': 'invoice_no', 'dlc name': 'dlc',
};
const LABOUR = ['lala', 'lalchand', 'ramprasad', 'lallu', 'ramnath', 'baijnath', 'thakurdin', 'ramvishwas', 'lalu'];

const raw = (v: any) => (v && typeof v === 'object' && !(v instanceof Date) ? ('result' in v ? v.result : 'richText' in v ? v.richText.map((t: any) => t.text).join('') : v.text ?? null) : v);
const cache = new Map<string, number>();
const resolver = (companyId: number) => async (kind: Kind, r: unknown) => {
  const n = cleanKind(kind, r); if (!n) return null;
  const k = `${kind}|${normKey(n)}`;
  if (!cache.has(k)) cache.set(k, (await masterId(companyId, kind, n))!);
  return cache.get(k)!;
};

for (const file of readdirSync('.').filter(f => /^(CIL|Annadata).*\.xlsx$/.test(f) && !f.startsWith('~$')).sort()) {
  const code = file.startsWith('CIL') ? 'CIL' : 'KHPL';
  const m = file.match(/(\d{2})\.(\d{2})\.(\d{4})/); if (!m) { console.log('skip (no date)', file); continue; }
  const rackDate = `${m[3]}-${m[2]}-${m[1]}`;
  const [co] = await q<{ id: number }>('select id from companies where code=$1', [code]);
  const rk = await q<{ id: number }>('insert into racks(company_id,rack_date,seq) values ($1,$2,1) on conflict do nothing returning id', [co.id, rackDate]);
  if (!rk.length) { console.log('exists, skipped:', file); continue; }
  const cfg = cfgOf(code), resolve = resolver(co.id);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet('Data Sheet') ?? wb.worksheets[0];
  const colMap: Record<number, string> = {};
  ws.getRow(1).eachCell((c, i) => {
    const h = String(raw(c.value) ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (ALIAS[h]) colMap[i] = ALIAS[h]; else if (LABOUR.includes(h)) colMap[i] = 'L:' + h;
  });
  let n = 0, lastDate = rackDate;
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r), v: Record<string, any> = {}, labour: { name: string; bags: number }[] = [];
    for (const [i, key] of Object.entries(colMap)) {
      const val = raw(row.getCell(+i).value);
      if (val == null || val === '') continue;
      if (key.startsWith('L:')) { if (num(val)) labour.push({ name: key.slice(2), bags: num(val)! }); } else v[key] = val;
    }
    if (!v.truck && !v.party) continue;                      // blank / footer rows
    const date = toISODate(v.dispatch_date) ?? lastDate; lastDate = date;
    if (num(v.bags) != null) delete v.qty_mt;                // always re-derive MT from bags (central rule)
    const full = fillMissing(cfg, v, ['qty_mt', 'bags', 'freight', 'amount']);
    await saveDispatch(co.id, code, { rack_id: rk[0].id, dispatch_date: date, row_no: ++n, values: full, labour }, undefined, resolve);
  }
  console.log(file, '→', code, rackDate, 'rows:', n);
}
await q(`update masters m set use_count = c.n from (
  select id, count(*) n from (
    select truck_id id from dispatches union all select product_id from dispatches union all select party_id from dispatches
    union all select dmo_id from dispatches union all select place_id from dispatches union all select dlc_id from dispatches union all select labourer_id from dispatch_labour) x
  where id is not null group by id) c where c.id=m.id`);
// bill-to → party mapping from the imported Excel history (priority 1), then the reference list
for (const st of readFileSync('db/hierarchy.sql', 'utf8').split(/\n-- ;;\n/).map(x => x.replace(/^--.*$/gm, '').trim()).filter(Boolean)) await q(st);
console.log('done');
