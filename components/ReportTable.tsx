import Link from 'next/link';
import { fmtMT, fmtMoney } from './format';
import { totalsOf, type Report } from '@/lib/reports';
const cell = (t: string | undefined, v: any) => v == null || v === '' ? '' : t === 'money' ? fmtMoney(v) : t === 'mt' ? fmtMT(v) : t === 'int' ? (+v).toLocaleString('en-IN') : t === 'pct' ? (+v).toFixed(1) + '%' : String(v);
const isNum = (t?: string) => t === 'money' || t === 'mt' || t === 'int' || t === 'pct';
export default function ReportTable({ rep }: { rep: Report }) {
  const kpis = rep.kpis?.length ? <div className="grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginBottom: 12 }}>
    {rep.kpis.map(k => <div key={k.label} className="stat"><span>{k.label}</span><b>{k.value == null ? '—' : cell(k.t, k.value)}</b></div>)}</div> : null;
  const warn = rep.warn?.length ? <div className="card" style={{ padding: '8px 12px', marginBottom: 10, borderLeft: '4px solid var(--accent)', fontSize: 13 }}>
    {rep.warn.map((w, i) => <div key={i}>⚠ {w}</div>)}</div> : null;
  if (!rep.rows.length) return <>{warn}<div className="card mute">No data for these filters.</div></>;
  const tot = totalsOf(rep);
  return <>{kpis}{warn}<div className="tw"><table>
    <thead><tr>{rep.cols.map(c => <th key={c.k} className={isNum(c.t) ? 'n' : ''}>{c.label}</th>)}</tr></thead>
    <tbody>{rep.rows.map((r, i) => <tr key={i} style={r.level === 0 ? { background: '#eef6f9', fontWeight: 600 } : r.level === 1 ? { background: '#f8fbfc' } : undefined}>{rep.cols.map(c => {
      if (c.t === 'list') { const L = (r[c.k] ?? []) as any[]; const u = c.unit ?? 'item';
        return <td key={c.k}>{L.length ? <details><summary>{L.length} {u}{L.length === 1 ? '' : 's'}</summary>
          <ul style={{ margin: '4px 0 0', paddingLeft: 16, fontWeight: 400, whiteSpace: 'nowrap' }}>{L.map((e, j) => <li key={j}>{c.fmt ? c.fmt(e) : JSON.stringify(e)}</li>)}</ul>
        </details> : <span className="mute">—</span>}</td>; }
      const h = c.href?.(r); const v = cell(c.t, r[c.k]);
      return <td key={c.k} className={isNum(c.t) ? 'n' : ''} style={c.indent ? { paddingLeft: 10 + (r.level ?? 0) * 22 } : undefined}>{c.indent && r.level > 0 ? '↳ ' : ''}{h ? <Link href={h}>{v}</Link> : v}</td>; })}</tr>)}
      <tr>{rep.cols.map((c, i) => <td key={c.k} className={isNum(c.t) ? 'n' : ''}><b>{i === 0 ? 'Total' : c.k in tot ? cell(c.t, tot[c.k]) : ''}</b></td>)}</tr></tbody>
  </table></div></>;
}
