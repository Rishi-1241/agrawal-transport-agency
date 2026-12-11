import { q, ensureLabourers, LABOUR_ORDER } from '@/lib/db';
import { currentCompany, rackLabel, type SP } from '@/lib/queries';
import RackTabs from '@/components/RackTabs';
import RackPicker from '@/components/RackPicker';
import WagonMap from '@/components/WagonMap';

// Wagon allotment: pick a rack, split its SATNA wagons among labourers. Saving sets each labourer's unloading bags.
export default async function Wagons({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams; const { id: co } = await currentCompany(); await ensureLabourers(co);
  const racks = await q(`select r.id, to_char(r.rack_date,'YYYY-MM-DD') rack_date, r.seq, r.name, r.rr_no, count(w.id)::int wagons, count(w.id) filter (where w.labourer_id is null)::int open
    from racks r join rr_wagons w on w.rack_id=r.id where r.company_id=$1 group by r.id order by r.rack_date desc, r.seq desc`, [co]);
  const cur = racks.find((r: any) => String(r.id) === sp.rack) ?? racks.find((r: any) => r.open > 0) ?? racks[0];
  const [labs, wagons] = cur ? await Promise.all([
    q<{ name: string }>(`select name from masters where company_id=$1 and kind='labourer' order by ${LABOUR_ORDER}, use_count desc, name`, [co]),
    q(`select w.id, w.sl_no, w.wagon_no, w.wagon_type, w.product, w.bags, w.qty_mt, w.delivery_no, m.name as labourer
       from rr_wagons w left join masters m on m.id=w.labourer_id where w.rack_id=$1 order by w.sl_no nulls last, w.id`, [cur.id]),
  ]) : [[], []];
  return <>
    <h2>Rack Management</h2><RackTabs active="wagons" />
    {!cur ? <div className="card mute">No racks with wagons yet. Create a rack with the RR Excel in + New Rack.</div> : <>
      <RackPicker value={cur.id} racks={racks.map((r: any) => ({ id: r.id, label: `${rackLabel(r)}${r.rr_no ? ' · RR ' + r.rr_no : ''} · ${r.wagons} wagons${r.open ? ` · ${r.open} to allot` : ' · allotted'}` }))} />
      <WagonMap key={cur.id + ':' + wagons.map((w: any) => w.id + w.labourer).join()} rackId={cur.id} wagons={wagons as any} labourers={(labs as any[]).map(l => l.name)} />
    </>}
  </>;
}
