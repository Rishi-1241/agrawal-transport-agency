import ExcelJS from 'exceljs';
import { q } from '@/lib/db';
import { currentCompany, queryDispatches } from '@/lib/queries';
import { fmtDate } from '@/lib/normalize';

export const runtime = 'nodejs';
const LAB = ['Lala', 'Lalchand', 'Ramprasad', 'Lallu', 'Ramnath', 'Baijnath', 'Thakurdin', 'Ramvishwas', 'Lalu'];
const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
type Col = { h: string; k?: string; f?: (r: number, c: Record<string, string>) => string };

// Excel export in the same column layout as the original rack workbooks (filters: rack, from, to, q).
export async function GET(req: Request) {
  const { id: co, code, cfg } = await currentCompany();
  const sp = Object.fromEntries(new URL(req.url).searchParams) as Record<string, string>;
  const { rows } = await queryDispatches(co, sp, true, false, 'RACK');
  const ids = rows.map((r: any) => r.id);
  const lab = ids.length ? await q<{ dispatch_id: number; name: string; bags: number }>(
    'select l.dispatch_id, m.name, l.bags from dispatch_labour l join masters m on m.id=l.labourer_id where l.dispatch_id = any($1::bigint[])', [ids]) : [];
  const labBy = new Map<string, number>(lab.map(l => [`${l.dispatch_id}|${l.name}`, l.bags]));
  const names = Array.from(new Set([...LAB.map(n => n.toUpperCase()), ...lab.map(l => l.name)])).filter(n => LAB.map(x => x.toUpperCase()).includes(n) || lab.some(l => l.name === n));
  const kg = cfg.kgPerBag;
 
  const cols: Col[] = code === 'KHPL'
    ? [{ h: 'TRUCK CHIT NO.', k: 'chit_no' }, { h: 'Truck NO.', k: 'truck' }, { h: 'DATE', k: 'date' }, { h: 'Product', k: 'product' }, { h: 'DMO', k: 'dmo' }, { h: 'Party Name', k: 'party' }, { h: 'Place', k: 'place' },
      { h: 'Qty in Bags', k: 'bags' }, { h: 'Qty in MT', f: (r, c) => `=(${c['Qty in Bags']}${r}*${kg})/1000` }, { h: 'Distance', k: 'distance' }, { h: 'Rate', k: 'rate' },
      { h: 'PAID RATE', f: (r, c) => `=${c['Distance']}${r}*${c['Rate']}${r}*${c['Qty in MT']}${r}` }, { h: 'contract rate', k: 'contract_rate' },
      { h: 'Amount', f: (r, c) => `=(${c['contract rate']}${r}*${c['Qty in MT']}${r})+${c['PAID RATE']}${r}` }, { h: 'LR NO.', k: 'lr_no' }]
    : [{ h: 'TRUCK CHIT NO.', k: 'chit_no' }, { h: 'Truck NO.', k: 'truck' }, { h: 'DATE', k: 'date' }, { h: 'Product', k: 'product' }, { h: 'Party Name', k: 'party' },
      ...(rows.some((r: any) => r.dlc) ? [{ h: 'DLC NAME', k: 'dlc' }] : []), { h: 'DMO', k: 'dmo' }, { h: 'Sale Type', k: 'sale_type' }, { h: 'Driver', k: 'driver_name' }, { h: 'Motor Malik', k: 'owner' }, { h: 'RR No.', k: 'rr_no' },
      { h: 'Qty in Bags', k: 'bags' }, { h: 'Qty in MT', f: (r, c) => `=((${c['Qty in Bags']}${r}*${kg})/1000)` }, { h: 'LR NO.', k: 'lr_no' }];
  const tail: Col[] = [{ h: code === 'KHPL' ? 'ADVANCE' : 'ADV', k: 'advance' }, { h: 'Invoice No.', k: 'invoice_no' }, { h: 'Remaining Balance', k: 'balance' }];
  const all: Col[] = [...cols, ...names.map(n => ({ h: title(n), k: 'L:' + n })), ...tail];
  const letter = (i: number) => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
  const cmap: Record<string, string> = Object.fromEntries(all.map((c, i) => [c.h, letter(i)]));

  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Data Sheet');
  ws.addRow(all.map(c => c.h)).font = { bold: true };
  rows.forEach((r: any, i: number) => {
    const n = i + 2;
    ws.addRow(all.map(c => {
      if (c.f) { const key = c.h === 'Qty in MT' ? 'qty_mt' : c.h === 'PAID RATE' ? 'freight' : 'amount'; return { formula: c.f(n, cmap).slice(1), result: r[key] == null ? undefined : +r[key] }; }
      if (c.k === 'date') return fmtDate(r.dispatch_date).replace(/-/g, '.');
      if (c.k!.startsWith('L:')) return labBy.get(`${r.id}|${c.k!.slice(2)}`) ?? null;
      const v = r[c.k!] ?? r.extra?.[c.k!];
      if (/^(chit_no|lr_no)$/.test(c.k!) && /^\d+$/.test(String(v))) return +v;
      return v == null || v === '' ? null : /^(bags|distance|rate|contract_rate|advance|balance)$/.test(c.k!) ? +v : v;
    }));
  });
  const last = rows.length + 1, tr = ws.addRow([]);
  for (const h of ['Qty in Bags', 'Qty in MT', ...names.map(title), tail[0].h]) {
    const L = cmap[h]; if (L) tr.getCell(L).value = { formula: `SUM(${L}2:${L}${last})` };
  }
  tr.font = { bold: true };
  ws.columns.forEach((c, i) => { c.width = Math.max(10, String(all[i].h).length + 2, all[i].k === 'party' || all[i].k === 'dmo' ? 26 : 0); });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  const fname = sp.rack && rows[0] ? `${code} ${fmtDate(rows[0].rack_date).replace(/-/g, '.')}${rows[0].rack_seq > 1 ? ` #${rows[0].rack_seq}` : ''}.xlsx` : `${code} export.xlsx`;
  return new Response(buf as ArrayBuffer, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${fname}"` } });
}
