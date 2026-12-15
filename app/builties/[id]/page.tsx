import { notFound } from 'next/navigation';
import Link from 'next/link';
import { q } from '@/lib/db';
import { currentCompany, DISPATCH_SELECT, DISPATCH_JOIN, type SP } from '@/lib/queries';
import { buildBuilty, builtyLabel, type BuiltyModel } from '@/lib/builty';
import BuiltyEditor from '@/components/BuiltyEditor';
import AutoPrint from '@/components/AutoPrint';
import { sectionCodes } from '@/lib/section';
import { hindiFromDb } from '@/lib/hindi-db';

// [id] = dispatch id. Saved billty shows its stored snapshot; otherwise a preview built from the truck chit.
export default async function Billty({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
 const { id } = await params; const sp = await searchParams; const { id: co, code, cfg } = await currentCompany();
 const [[d], [b], codes] = await Promise.all([ // independent reads run together (page latency)
 q(`select ${DISPATCH_SELECT} ${DISPATCH_JOIN} where d.id=$1 and d.company_id=$2`, [id, co]),
 q(`select *, to_char(builty_date,'YYYY-MM-DD') bd from builties where dispatch_id=$1`, [id]),
 sectionCodes(co)]);
 if (!d) notFound();
  const sec = d.section === 'GODOWN' ? 'GODOWN' : 'RACK'; const sc = codes[sec];
 const live = buildBuilty(cfg, d, b ? builtyLabel(code, b.builty_no, sec, sc) : 'PREVIEW', '', sc);
 const m: BuiltyModel = b ? {
 ...live, date: b.bd, billTo: b.consignor_name ?? '', billGstin: b.consignor_gstin ?? '', partyName: b.party_name ?? '',
 motorMalik: b.motor_malik || live.motorMalik, doNo: b.do_no ?? '', truckNo: b.truck_no ?? '', productCode: b.product_code ?? '', advance: b.advance == null ? null : +b.advance,
 bags: b.bags ?? live.bags, qtyMt: b.qty_mt == null ? live.qtyMt : +b.qty_mt, consignor: b.consignor || live.consignor, shipTo: b.ship_to ?? '', shipGstin: b.ship_gstin ?? '', driverMobile: b.driver_mobile ?? '', partyContactNumber: b.party_contact_number ?? live.partyContactNumber, from: b.from_place ?? '', to: b.to_place ?? '', agencyName: b.agency_name ?? '', agencyPhone: b.agency_phone ?? '', agencyAddress: b.agency_address ?? '',
 } : live;
 // Print names: masters' Hindi abbreviation first (party / destination); Google is only used for names not in the DB
 const hi = await hindiFromDb(co, [m.partyName, m.shipTo || m.to, m.to]);
 return <>
 <AutoPrint on={sp.print === '1' && !!b} />
 <div className="no-print">{sec === 'GODOWN' ? <Link href="/builties?section=GODOWN">← Back to Billty (LR) · P/G Godown</Link> : <><Link href="/builties">← Back to Billty (LR)</Link> · <Link href="/records">Truck Chit</Link> · <Link href={`/entry/${id}`}>Edit truck chit</Link></>}</div>
 {/* key: after Save the editor must remount with the saved row (number, fields). Its state is seeded from props only once, so without this Save & Print printed the stale "PREVIEW" with no LR number. */}
 <BuiltyEditor key={b ? `${b.id}-${String(b.updated_at)}` : 'new'} dispatchId={d.id} model={{ ...m, hi }} saved={!!b} />
 </>;
}
