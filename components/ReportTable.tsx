import Link from 'next/link';
import { fmtN, fmtMoney } from './format';
import { totalsOf, type Report } from '@/lib/reports';
const cell = (t: string | undefined, v: any) => v == null || v === '' ? '' : t === 'money' ? fmtMoney(v) : t === 'mt' ? fmtN(v) : t === 'int' ? (+v).toLocaleString('en-IN') : String(v);
export default function ReportTable({ rep }: { rep: Report }) {
  if (!rep.rows.length) return <div className="card mute">No data for these filters.</div>;
  const tot = totalsOf(rep); const num = (t?: string) => t === 'money' || t === 'mt' || t === 'int';
  return <div className="tw"><table>
    <thead><tr>{rep.cols.map(c => <th key={c.k} className={num(c.t) ? 'n' : ''}>{c.label}</th>)}</tr></thead>
    <tbody>{rep.rows.map((r, i) => <tr key={i}>{rep.cols.map(c => {
      const h = c.href?.(r); const v = cell(c.t, r[c.k]);
      if (c.t === 'list') { const L = (r[c.k] ?? []) as { labourer: string; bags: number; chit_no: string | null; dispatch_date: string }[];
        return <td key={c.k}>{L.length ? <details><summary>{L.length} load{L.length === 1 ? '' : 's'}</summary>
          <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>{L.map((e, j) => <li key={j}>{e.labourer} — {(+e.bags).toLocaleString('en-IN')} bags · Chit {e.chit_no || '—'} ({e.dispatch_date})</li>)}</ul>
        </details> : <span className="mute">—</span>}</td>; }
      return <td key={c.k} className={num(c.t) ? 'n' : ''}>{h ? <Link href={h}>{v}</Link> : v}</td>; })}</tr>)}
      <tr>{rep.cols.map((c, i) => <td key={c.k} className={num(c.t) ? 'n' : ''}><b>{i === 0 ? 'Total' : c.k in tot ? cell(c.t, tot[c.k]) : ''}</b></td>)}</tr></tbody>
  </table></div>;
}
