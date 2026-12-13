import { currentCompany, queryDispatches, companyRacks, companyDlcs, type SP } from '@/lib/queries';
import RecordsTable from '@/components/RecordsTable';
import { Filters, Pager } from '@/components/Filters';
import { fmtN } from '@/components/format';

// All entries across racks. Rack summary lives on the Rack page; the rack filter here filters in place.
export default async function Records({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
   const { id, code } = await currentCompany();
  const [racks, dlcs, { rows, page, total }] = await Promise.all([companyRacks(id), companyDlcs(id), queryDispatches(id, sp, false, false, 'RACK')]);
  const exportQs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
  return <>
    <h2>Truck Chit</h2>
    <p className="mute">All saved truck chits. Generate the billty (LR) of any chit from here.</p>
    <Filters racks={racks} dlcs={dlcs} sp={sp} action="/records" />
    <div className="row" style={{ marginBottom: 12, alignItems: 'center' }}>
      <span className="mute">{total.n} rows · {total.bags} bags · {fmtN(total.mt)} MT</span>
      <a className="btn ghost sm" href={`/api/export?${exportQs}`}>⬇ Excel</a></div>
    <RecordsTable code={code} rows={rows} />
    <Pager sp={sp} page={page} n={total.n} action="/records" />
  </>;
}
