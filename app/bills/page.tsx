import { currentCompany, queryDispatches, companyRacks, companyDlcs, type SP } from '@/lib/queries';
import RecordsTable from '@/components/RecordsTable';
import { Filters, Pager } from '@/components/Filters';
export default async function Bills({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams; const { id, code } = await currentCompany();
  const [racks, dlcs, { rows, page, total }] = await Promise.all([companyRacks(id), companyDlcs(id), queryDispatches(id, sp)]);
  return <>
    <h2>Bill Generation</h2>
    <p className="mute">One bill per dispatch record. Open a record to generate, print, or save it as PDF.</p>
    <Filters racks={racks} dlcs={dlcs} sp={sp} action="/bills" />
    <RecordsTable code={code} rows={rows} mode="bills" />
    <Pager sp={sp} page={page} n={total.n} action="/bills" />
  </>;
}
