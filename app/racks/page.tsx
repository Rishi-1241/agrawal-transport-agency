import Link from 'next/link';
import { q, rackProducts } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import RackTabs from '@/components/RackTabs';
import { fmtDate } from '@/lib/normalize';
import { stockOf } from '@/lib/calc';

// One line per rack: what came in (RR wagons), what went out (dispatches), what is left.
export default async function Racks() {
  const { id, cfg } = await currentCompany();
  const racks = await q(`select r.id, r.seq, r.rr_no, r.rr_qty_mt, to_char(r.rack_date,'YYYY-MM-DD') rack_date,
    (select count(*)::int from rr_wagons w where w.rack_id=r.id) wagons, (select count(*)::int from rr_wagons w where w.rack_id=r.id and w.labourer_id is null) open,
    (select sum(w.bags)::int from rr_wagons w where w.rack_id=r.id) wag_bags, (select coalesce(sum(d.bags),0)::int from dispatches d where d.rack_id=r.id) out_bags
    from racks r where r.company_id=$1 order by r.rack_date desc, r.seq desc`, [id]);
  const prods = await rackProducts(racks.map((r: any) => r.id));
  return <>
    <h2>Rack Management</h2><RackTabs active="list" />
    <div className="tw"><table><thead><tr><th>Rack arrival</th><th>RR No.</th><th>Product</th><th className="n">Wagons</th><th className="n">Incoming bags</th><th className="n">Outgoing bags</th><th className="n">Remaining bags</th><th></th></tr></thead>
      <tbody>{racks.map((r: any) => { const s = stockOf(r.wag_bags, r.rr_qty_mt, r.out_bags, cfg.kgPerBag); return <tr key={r.id}>
        <td><Link href={`/racks/${r.id}`}>{fmtDate(r.rack_date)}{r.seq > 1 ? ` #${r.seq}` : ''}</Link></td><td>{r.rr_no ?? ''}</td><td>{(prods[r.id] ?? []).join(', ')}</td>
        <td className="n">{r.wagons}{r.open > 0 && <span className="bad"> ({r.open} to allot)</span>}</td>
        <td className="n">{s.incoming ?? '—'}</td><td className="n">{s.outgoing}</td><td className="n">{s.remaining == null ? '—' : <b className={s.remaining < 0 ? 'bad' : ''}>{s.remaining}</b>}</td>
        <td><Link className="btn ghost sm" href={`/racks/${r.id}`}>Open</Link> <Link className="btn ghost sm" href={`/entry?rack=${r.id}`}>+ Entry</Link></td></tr>; })}</tbody></table></div>
    {!racks.length && <p className="mute">No racks yet. Go to + New Rack to upload the RR file.</p>}
  </>;
}
