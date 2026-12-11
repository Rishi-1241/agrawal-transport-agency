import { notFound } from 'next/navigation';
import Link from 'next/link';
import { q } from '@/lib/db';
import { currentCompany, DISPATCH_SELECT, DISPATCH_JOIN, type SP } from '@/lib/queries';
import { buildBuilty, builtyLabel, type BuiltyModel } from '@/lib/builty';
import BuiltyEditor from '@/components/BuiltyEditor';
import AutoPrint from '@/components/AutoPrint';

// [id] = dispatch id. Saved builty shows its stored snapshot; otherwise a preview built from the truck chit.
export default async function Builty({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
 const { id } = await params; const sp = await searchParams; const { id: co, code, cfg } = await currentCompany();
 const [d] = await q(`select ${DISPATCH_SELECT} ${DISPATCH_JOIN} where d.id=$1 and d.company_id=$2`, [id, co]);
 if (!d) notFound();
 const [b] = await q(`select *, to_char(builty_date,'YYYY-MM-DD') bd from builties where dispatch_id=$1`, [id]);
 const live = buildBuilty(cfg, d, b ? builtyLabel(code, b.builty_no) : 'PREVIEW');
 const m: BuiltyModel = b ? {
 ...live, date: b.bd, billTo: b.consignor_name ?? '', billGstin: b.consignor_gstin ?? '', partyName: b.party_name ?? '',
 motorMalik: b.motor_malik ?? '', doNo: b.do_no ?? '', truckNo: b.truck_no ?? '', productCode: b.product_code ?? '', advance: b.advance == null ? null : +b.advance,
 bags: b.bags ?? live.bags, qtyMt: b.qty_mt == null ? live.qtyMt : +b.qty_mt, consignor: b.consignor || live.consignor, shipTo: b.ship_to ?? '', shipGstin: b.ship_gstin ?? '', driverMobile: b.driver_mobile ?? '', from: b.from_place ?? '', to: b.to_place ?? '', agencyName: b.agency_name ?? '', agencyPhone: b.agency_phone ?? '', agencyAddress: b.agency_address ?? '',
 } : live;
 return <>
 <div className="no-print"><Link href="/builties">← Back to Builty (LR)</Link> · <Link href="/records">Truck Chit</Link> · <Link href={`/entry/${id}`}>Edit truck chit</Link></div>
 <AutoPrint on={sp.print === '1' && !!b} />
 <BuiltyEditor dispatchId={d.id} model={m} saved={!!b} />
 </>;
}
