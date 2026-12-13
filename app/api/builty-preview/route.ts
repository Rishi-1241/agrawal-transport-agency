import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import { buildBuilty } from '@/lib/builty';
import { asSection, sectionCodes } from '@/lib/section';
import { cleanKind, normKey, num, toISODate } from '@/lib/normalize';
import { mobileDigits } from '@/lib/mobile';

// Read-only: builds the builty from the (unsaved) entry form values so it can be previewed in Data Entry before saving.
export async function POST(req: Request) {
 const { id: co, cfg } = await currentCompany(); const b = await req.json(); const v = b.values ?? {};
 const find = async (kind: string, name: unknown) => {
 const n = cleanKind(kind, name); if (!n) return undefined;
 return (await q('select * from masters where company_id=$1 and kind=$2 and norm=$3', [co, kind, normKey(n)]))[0];
 };
 const [product, party, dlc, truck, place, dmo] = await Promise.all(['product', 'party', 'dlc', 'truck', 'place', 'dmo'].map(k => find(k, k === 'party' && String(v.sale_type ?? '').toUpperCase() === 'PRIVATE' ? undefined : v[k]))); // PRIVATE has no party
 const [rack] = b.rack_id ? await q(`select to_char(rack_date,'YYYY-MM-DD') rack_date, seq from racks where id=$1 and company_id=$2`, [b.rack_id, co]) : [];
 const sale = String(v.sale_type ?? '').toUpperCase();
 const owner = String(v.owner ?? '').trim().toUpperCase() || (truck?.owner_id ? (await q('select name from owners where id=$1', [truck.owner_id]))[0]?.name : '');
 // already-saved builty (editing an entry): keep its DO number
 const [ex] = b.dispatch_id ? await q('select builty_no, do_no, advance from builties where dispatch_id=$1 and company_id=$2', [b.dispatch_id, co]) : [];
 const [dp] = b.dispatch_id ? await q('select advance from dispatches where id=$1 and company_id=$2', [b.dispatch_id, co]) : []; // advance set earlier (builty or older entry)
 const section = asSection(b.section);
 const d = {
 section, dispatch_date: toISODate(v.dispatch_date) ?? v.dispatch_date, sale_type: sale, driver_mobile: String(v.driver_mobile ?? '').trim(), extra: { consignor: String(v.consignor ?? '').trim(), party_contact_number: mobileDigits(v.party_contact_number), ship_to: String(v.ship_to ?? '').trim(), ship_gstin: String(v.ship_gstin ?? '').trim().toUpperCase() },
 party: sale === 'PRIVATE' ? String(v.ship_to ?? '').trim() : party?.name ?? (sale === 'DLC' ? dlc?.name : null) ?? String(v.party ?? '').trim().toUpperCase(),
 dlc: sale === 'PRIVATE' ? '' : dlc?.name ?? String(v.dlc ?? '').trim().toUpperCase(),
 owner, truck: truck?.name ?? cleanKind('truck', v.truck), product: product?.name ?? String(v.product ?? '').trim().toUpperCase(),
 product_bill: product?.print_name || product?.name || String(v.product ?? '').trim().toUpperCase(), hsn: product?.hsn ?? '',
 advance: ex?.advance ?? dp?.advance ?? null, chit_no: String(v.chit_no ?? '').trim(), bags: num(v.bags), qty_mt: num(v.qty_mt), rack_date: rack?.rack_date, rack_seq: rack?.seq,
 dmo: dmo?.name ?? String(v.dmo ?? '').trim().toUpperCase(), dmo_print: dmo?.print_name, dmo_gstin: dmo?.gstin, bill_gstin: String(v.bill_gstin ?? '').trim(), party_gstin: party?.gstin ?? dlc?.gstin, party_phone: party?.contact_phone ?? dlc?.contact_phone, from_place: String(v.from_place ?? '').trim().toUpperCase(), place: place?.name ?? String(v.place ?? '').trim().toUpperCase(),
 };
 return NextResponse.json({ builty: buildBuilty(cfg, d, ex ? String(ex.builty_no) : 'PREVIEW', ex?.do_no ?? '', (await sectionCodes(co))[section]) });
}
