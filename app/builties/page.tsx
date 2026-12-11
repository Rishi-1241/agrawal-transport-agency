import Link from 'next/link';
import { currentCompany, queryDispatches, companyRacks, companyDlcs, type SP } from '@/lib/queries';
import { builtyLabel } from '@/lib/builty';
import { fmtDate } from '@/lib/normalize';
import { fmtMoney } from '@/components/format';
import { Filters, Pager } from '@/components/Filters';

// Only truck chits whose builty has been generated. Chits without a builty are listed (and generated) under Truck Chit.
export default async function Builties({ searchParams }: { searchParams: Promise<SP> }) {
 const sp = await searchParams; const { id, code } = await currentCompany();
 const [racks, dlcs, { rows, page, total }] = await Promise.all([companyRacks(id), companyDlcs(id), queryDispatches(id, sp, false, true)]);
 return <>
 <h2>Builty (LR)</h2>
 <p className="mute">Generated builties only. {total.n} builties. To create one, open <Link href="/records">Truck Chit</Link> and press “Generate LR”.</p>
 <Filters racks={racks} dlcs={dlcs} sp={sp} action="/builties" />
 {!rows.length ? <div className="card mute">No builties generated yet.</div> : <div className="tw"><table>
 <thead><tr><th>Builty No.</th><th>Date</th><th>Truck Chit No.</th><th>Party / DLC</th><th>Motor Malik</th><th>DO No.</th><th>Vehicle No.</th><th>Product</th><th className="n">Advance</th><th>From</th><th>To</th><th></th></tr></thead>
 <tbody>{rows.map(r => <tr key={r.id}>
 <td>{builtyLabel(code, r.builty_no)}</td><td>{fmtDate(r.dispatch_date)}</td><td>{r.chit_no ?? ''}</td><td>{r.party ?? r.dlc ?? ''}</td><td>{r.owner ?? ''}</td>
 <td>{r.builty_do ?? ''}</td><td>{r.truck ?? ''}</td><td>{r.product ?? ''}</td><td className="n">{r.advance == null ? '' : fmtMoney(r.advance)}</td><td>{r.from_place ?? ''}</td><td>{r.place ?? r.party ?? r.dlc ?? ''}</td>
 <td><Link className="btn sm" href={`/builties/${r.id}`}>Open</Link></td></tr>)}</tbody>
 </table></div>}
 <Pager sp={sp} page={page} n={total.n} action="/builties" />
 </>;
}
