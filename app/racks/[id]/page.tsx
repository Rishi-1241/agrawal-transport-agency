import { notFound } from 'next/navigation';
import Link from 'next/link';
import { q, rackProducts } from '@/lib/db';
import { currentCompany, queryDispatches, rackLabel, type SP } from '@/lib/queries';
import RecordsTable from '@/components/RecordsTable';
import { Pager } from '@/components/Filters';
import LiveFilters from '@/components/LiveFilters';
import RackEdit from '@/components/RackEdit';
import { fmtDate } from '@/lib/normalize';
import { fmtN } from '@/components/format';
import { stockOf } from '@/lib/calc';

export default async function RackPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params; const query = await searchParams; const sp = { ...query, rack: id }; const { id: co, code, cfg } = await currentCompany();
  // rack header, its products and its dispatch list do not depend on each other → one parallel round-trip
  const [[r], products0, { rows, page, total }] = await Promise.all([q(`select r.*, to_char(rack_date,'YYYY-MM-DD') as rack_date,
    (select to_char(min(dispatch_date),'YYYY-MM-DD') from dispatches where rack_id=r.id) as out_from,
    (select to_char(max(dispatch_date),'YYYY-MM-DD') from dispatches where rack_id=r.id) as out_to,
    (select count(*)::int from rr_wagons w where w.rack_id=r.id) as wagons, (select sum(bags)::int from rr_wagons w where w.rack_id=r.id) as wag_bags, (select count(*)::int from rr_wagons w where w.rack_id=r.id and w.labourer_id is null) as unallotted from racks r where r.id=$1 and r.company_id=$2`, [id, co]), rackProducts([+id]), queryDispatches(co, sp)]);
  if (!r) notFound();
  const products = products0[r.id] ?? [];
  const st = stockOf(r.wag_bags, r.rr_qty_mt, total.bags, cfg.kgPerBag);
  return <>
    <div><Link href="/racks">← All racks</Link></div>
    <h2>Rack: {rackLabel(r)}</h2>
    <div className="stats">
      <div className="stat"><span>Arrived</span><b style={{ fontSize: 17 }}>{fmtDate(r.rack_date)}</b></div>
      <div className="stat"><span>Product</span><b style={{ fontSize: 17 }}>{products.join(', ') || '—'}</b></div>
 <div className="stat"><span>RR No.</span><b style={{ fontSize: 17 }}>{r.rr_no ?? '—'}</b></div>
      <div className="stat"><span>Incoming</span><b>{st.incoming ?? '—'} bags</b></div>
      <div className="stat"><span>Outgoing</span><b>{total.bags} bags</b></div>
      <div className="stat"><span>Remaining</span><b className={st.remaining != null && st.remaining < 0 ? 'bad' : ''}>{st.remaining ?? '—'} bags</b></div>
    </div>
    <div className="row" style={{ marginBottom: 14 }}>
      <Link className="btn" href={`/entry?rack=${id}`}>+ Add entry</Link>
      <Link className="btn ghost" href={`/racks/wagons?rack=${id}`}>Wagon allotment{r.unallotted ? ` (${r.unallotted} to allot)` : ''}</Link>
      <Link className="btn ghost" href={`/racks/${id}/labour`}>Labour &amp; payments</Link>
      <a className="btn ghost" href={`/api/export?rack=${id}`}>⬇ Excel</a>
      <RackEdit rack={{ id: r.id, rack_date: r.rack_date, rr_no: r.rr_no ?? '', products }} />
    </div>
    <LiveFilters sp={query} action={`/racks/${id}`} invoice sale qLabel="Search this rack" />
    <RecordsTable code={code} rows={rows} hideRack />
    <Pager sp={sp} page={page} n={total.n} action={`/racks/${id}`} />
  </>;
}
