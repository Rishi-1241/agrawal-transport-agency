import Link from 'next/link';
import { cfgOf, columnLabel } from '@/lib/config';
import { fmtDate } from '@/lib/normalize';
import { fmtN, fmtMT } from './format';
import RowActions from './RowActions';

const NUMERIC = new Set(['bags', 'qty_mt', 'advance', 'distance', 'rate', 'contract_rate', 'freight', 'amount', 'balance', 'freight_amt', 'unloading']);
export default function RecordsTable({ code, rows, mode = 'records', hideRack = false }: { code: string; rows: any[]; mode?: 'records' | 'bills'; hideRack?: boolean }) {
  const cfg = cfgOf(code);
  const BILL_COLS = ['lr_no', 'dispatch_date', 'truck', 'party', 'bags', 'qty_mt', 'invoice_no'];
  const cols = cfg.columns.filter(k => mode === 'records' || BILL_COLS.includes(k)).map(k => ({ key: k, label: columnLabel(cfg, k), extra: cfg.fields.find(f => f.key === k)?.extra }));
  if (!rows.length) return <div className="card mute">No records found.</div>;
  return (
    <div className="tw"><table>
      <thead><tr>{!hideRack && <th>Rack</th>}{cols.map(c => <th key={c.key} className={NUMERIC.has(c.key) ? 'n' : ''}>{c.label}</th>)}{mode === 'records' && <th>Billty (LR)</th>}<th></th></tr></thead>
      <tbody>{rows.map(r => (
        <tr key={r.id}>
          {!hideRack && <td>{r.rack_id == null ? <span className="mute">P/G Godown</span> : <Link href={`/racks/${r.rack_id}`}>{fmtDate(r.rack_date)}{r.rack_seq > 1 ? ` #${r.rack_seq}` : ''}</Link>}</td>}
          {cols.map(c => <td key={c.key} className={NUMERIC.has(c.key) ? 'n' : ''}>
            {c.key === 'dispatch_date' ? fmtDate(r.dispatch_date) : c.key === 'qty_mt' ? fmtMT(r[c.key]) : NUMERIC.has(c.key) ? fmtN(r[c.key]) : (c.extra ? r.extra?.[c.key] : r[c.key]) ?? ''}</td>)}
          {mode === 'records' && <td>{r.builty_no ? <Link href={`/builties/${r.id}`}>{`LR ${r.builty_no}`}</Link> : <Link className="btn sm" href={`/builties/${r.id}`}>Generate LR</Link>}</td>}
 <td>{mode === 'bills'
            ? <Link className="btn sm" href={`/bills/${r.id}`}>{r.bill_id ? 'Open bill' : 'Generate bill'}</Link>
            : <RowActions id={r.id} builtyNo={r.builty_no} />}</td>
        </tr>))}</tbody>
    </table></div>
  );
}
