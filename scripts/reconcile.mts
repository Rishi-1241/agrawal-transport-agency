// One-off master-data clean-up: `npx tsx --env-file=.env.local scripts/reconcile.mts`
// 1) backs up masters + the dispatch columns it can change to db/backups  2) merges duplicate / misspelt masters  3) re-applies db/hierarchy.sql (types, bill-to links, sale types).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { q } from '../lib/db';
import { mergeMaster } from '../lib/merge';
import { normKey } from '../lib/normalize';

mkdirSync('db/backups', { recursive: true });
const file = `db/backups/masters-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
writeFileSync(file, JSON.stringify({
  masters: await q('select * from masters'),
  dispatches: await q('select id, party_id, dmo_id, dlc_id, truck_id, product_id, place_id, sale_type, bill_gstin from dispatches'),
  rack_labour: await q('select * from rack_labour'), dispatch_labour: await q('select * from dispatch_labour'),
}));
console.log('backup →', file);

// [company code, kind, duplicate / misspelt name, keep this name]
const MERGE: [string, string, string, string][] = [
  ['CIL', 'party', 'GUNOR MARKFED', 'GUNNORE MARKFED'], ['CIL', 'party', 'LAMHIKARHI SOCIETY', 'LAMIKARHI SOCIETY'], ['CIL', 'party', 'MALGAW SOCIETY', 'MALGAON SOCIETY'],
  ['CIL', 'party', 'PREET KIRANA & ANAJ BHANDAR RAMNAGAR', 'PREET KIRANA RAMNAGAR'], ['CIL', 'party', 'PREET KIRANA AND ANAJ RAMNAGAR', 'PREET KIRANA RAMNAGAR'],
  ['CIL', 'party', 'BABHAV LAXMI BANDHI', 'VAIBHAV LAXMI BANDHI'], ['CIL', 'party', 'JAI KAMTANATH KHAD AMARPATAN', 'JAI KAMTANATH KHAD BEEJ BHANDAR AMARPATAN'],
  ['CIL', 'party', 'PURSHOTTAM KHAD BIRSINGHPUR', 'PURSHOTTAM KHAD BIRSINGPUR'], ['CIL', 'dmo', 'BABHAV LAXMI BANDHI', 'VAIBHAV LAXMI BANDHI'],
  ['CIL', 'dlc', 'AMARPATAN MARKFED PG', 'AMARPATAN MARKFED'], ['KHPL', 'party', 'CIVIL LINE MARKFED', 'CIVIL LINES MARKFED'], ['KHPL', 'dmo', 'SATNA', 'SATNA DMO'],
];
const find = async (co: string, kind: string, name: string) => (await q<{ id: number }>(
  'select m.id from masters m join companies c on c.id=m.company_id where c.code=$1 and m.kind=$2 and m.norm=$3', [co, kind, normKey(name)]))[0]?.id;
for (const [co, kind, from, to] of MERGE) {
  const f = await find(co, kind, from); if (!f) { console.log('skip (already done):', co, kind, from); continue; }
  const t = await find(co, kind, to);
  if (!t) { await q('update masters set name=$2, norm=$3 where id=$1', [f, to, normKey(to)]); console.log('renamed', co, kind, from, '→', to); continue; }
  await mergeMaster(f, t); console.log('merged', co, kind, from, '→', to);
}
const stmts = readFileSync('db/hierarchy.sql', 'utf8').split(/\n-- ;;\n/).map(x => x.replace(/^--.*$/gm, '').trim()).filter(Boolean);
for (const s of stmts) await q(s);
console.log('hierarchy applied:', stmts.length, 'statements');
const r = await q('select c.code, m.category, count(*)::int n from masters m join companies c on c.id=m.company_id where m.kind in (\'party\',\'dlc\') group by 1,2 order by 1,2');
console.log(r.map((x: any) => `${x.code} ${x.category} ${x.n}`).join(' | '));
