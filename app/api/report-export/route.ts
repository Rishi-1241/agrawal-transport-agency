import ExcelJS from 'exceljs';
import { currentCompany } from '@/lib/queries';
import { runReport, totalsOf } from '@/lib/reports';
export const runtime = 'nodejs';
export async function GET(req: Request) {
  const { id, code } = await currentCompany();
  const sp = Object.fromEntries(new URL(req.url).searchParams) as Record<string, string>;
  const rep = await runReport(sp.r ?? 'rack', id, sp);
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet(rep.title);
  ws.addRow(rep.cols.map(c => c.label)).font = { bold: true };
  const val = (t: string | undefined, v: any) => (v == null || v === '' ? null : t === 'money' || t === 'mt' || t === 'int' || t === 'pct' ? +v : v);
  for (const r of rep.rows) ws.addRow(rep.cols.map(c => c.t === 'list' ? (r[c.k] ?? []).map((e: any) => c.fmt?.(e) ?? '').join('; ') : c.indent && typeof r[c.k] === 'string' ? '    '.repeat(r.level ?? 0) + r[c.k] : val(c.t, r[c.k])));
  const tot = totalsOf(rep);
  ws.addRow(rep.cols.map((c, i) => (i === 0 ? 'Total' : c.k in tot ? tot[c.k] : null))).font = { bold: true };
  ws.columns.forEach((c, i) => (c.width = Math.max(12, rep.cols[i].label.length + 3)));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${code} ${rep.title}.xlsx"` } });
}
