import Link from 'next/link';
import { currentCompany, queryDispatches, companyRacks, companyDlcs, type SP } from '@/lib/queries';
import { builtyLabel } from '@/lib/builty';
import { sectionCodes, asSection, type Section } from '@/lib/section';
import { fmtDate } from '@/lib/normalize';
import { fmtMoney } from '@/components/format';
import { Filters, Pager } from '@/components/Filters';
import RowDelete from '@/components/RowDelete';

// Billty (LR) list of one section. RACK: only truck chits whose billty is generated. GODOWN: every godown entry (the billty is created with it).
export default async function BuiltyList({ sp }: { sp: SP }) {
 const section = asSection(sp.section); const { id, code } = await currentCompany(); const godown = section === 'GODOWN'; const action = '/builties';
 const [racks, dlcs, codes, { rows, page, total }] = await Promise.all([godown ? [] : companyRacks(id), companyDlcs(id), sectionCodes(id), queryDispatches(id, sp, false, !godown, section)]);
 return <>
 <h2>Billty (LR)</h2>
 <div className="row" style={{ marginBottom: 10 }}>{(['RACK', 'GODOWN'] as Section[]).map(s => <Link key={s} className={s === section ? 'btn' : 'btn ghost'} href={s === 'GODOWN' ? '/builties?section=GODOWN' : '/builties'}>{s === 'GODOWN' ? 'P/G Godown' : 'Rake'}</Link>)}</div>
 <p className="mute">{godown ? <>{total.n} billties. Create one from <Link href="/godown">P/G Godown Entry</Link> (no truck chit).</> : <>Generated builties only. {total.n} builties. To create one, open <Link href="/records">Truck Chit</Link> and press “Generate LR”.</>}</p>
 <Filters racks={racks} dlcs={dlcs} sp={sp} action={action} keep={['section']} />
 {!rows.length ? <div className="card mute">No builties generated yet.</div> : <div className="tw"><table>
 <thead><tr><th>Billty No.</th><th>Date</th>{!godown && <th>Truck Chit No.</th>}<th>Party / DLC</th><th>Motor Malik</th><th>DO No.</th><th>Vehicle No.</th><th>Product</th><th className="n">Advance</th><th>From</th><th>To</th><th></th></tr></thead>
 <tbody>{rows.map(r => <tr key={r.id}>
 <td>{r.builty_no == null ? '—' : builtyLabel(code, r.builty_no, section, codes[section])}</td><td>{fmtDate(r.dispatch_date)}</td>{!godown && <td>{r.chit_no ?? ''}</td>}<td>{r.party ?? r.dlc ?? ''}</td><td>{r.owner ?? ''}</td>
 <td>{r.builty_do ?? ''}</td><td>{r.truck ?? ''}</td><td>{r.product ?? ''}</td><td className="n">{r.advance == null ? '' : fmtMoney(r.advance)}</td><td>{r.from_place ?? ''}</td><td>{r.place ?? r.party ?? r.dlc ?? ''}</td>
 <td><Link className="btn sm" href={`/builties/${r.id}`}>Open</Link>{godown && r.builty_no == null && <> <RowDelete id={r.id} /></>}</td></tr>)}</tbody>
 </table></div>}
 <Pager sp={sp} page={page} n={total.n} action={action} />
 </>;
}
