import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import { buildBill } from '@/lib/bill';
import { cleanKind, normKey, num, round, toISODate } from '@/lib/normalize';
// Read-only: builds the bill from the (unsaved) entry form values so it can be previewed in Data Entry.
export async function POST(req: Request) {
  const { id: co, cfg } = await currentCompany(); const b = await req.json(); const v = b.values ?? {};
  const find = async (kind: string, name: unknown) => {
    const n = cleanKind(kind, name); if (!n) return undefined;
    return (await q('select * from masters where company_id=$1 and kind=$2 and norm=$3', [co, kind, normKey(n)]))[0];
  };
  const [product, dmo, party, dlc, truck] = await Promise.all(['product', 'dmo', 'party', 'dlc', 'truck'].map(k => find(k, k === 'party' && String(v.sale_type ?? '').toUpperCase() === 'PRIVATE' ? undefined : v[k]))); // PRIVATE has no party
  const [rack] = b.rack_id ? await q(`select rr_no, to_char(rack_date,'YYYY-MM-DD') rack_date, seq from racks where id=$1 and company_id=$2`, [b.rack_id, co]) : [];
  const [c] = await q('select unloading_rate from companies where id=$1', [co]);
  const bags = num(v.bags) ?? 0, mt = num(v.qty_mt) ?? 0, adv = num(v.advance) ?? 0;
  const rate = num(v.contract_rate) ?? (dmo?.rate != null ? +dmo.rate : null);
  const unl = num(v.unloading_rate) ?? (party?.unloading_rate != null ? +party.unloading_rate : dlc?.unloading_rate != null ? +dlc.unloading_rate : dmo?.unloading_rate != null ? +dmo.unloading_rate : +c.unloading_rate);
  const freightAmt = rate == null ? null : round(rate * mt, 2), unloading = round(bags * unl, 2);
  const d = {
    ...v, bags: v.bags, truck: cleanKind('truck', v.truck), lr_no: v.lr_no ?? null, invoice_no: v.invoice_no ?? null, dispatch_date: toISODate(v.dispatch_date) ?? v.dispatch_date,
    sale_type: String(v.sale_type || party?.category || 'SOCIETY').toUpperCase(),
    product_bill: product?.print_name || product?.name || String(v.product ?? '').toUpperCase(), hsn: product?.hsn ?? '',
    dmo: dmo?.name ?? String(v.dmo ?? '').toUpperCase(), dmo_print: dmo?.print_name, dmo_gstin: dmo?.gstin,
    party: String(v.sale_type).toUpperCase() === 'PRIVATE' ? String(v.ship_to ?? '').trim() : party?.name ?? (String(v.sale_type).toUpperCase() === 'DLC' ? dlc?.name : null) ?? String(v.party ?? '').toUpperCase(), party_gstin: party?.gstin ?? dlc?.gstin, party_contact: party?.contact_name ?? dlc?.contact_name, party_phone: party?.contact_phone ?? dlc?.contact_phone,
    dlc: String(v.sale_type).toUpperCase() === 'PRIVATE' ? '' : dlc?.name ?? String(v.dlc ?? '').toUpperCase(), owner: String(v.owner ?? '').toUpperCase() || (truck?.owner_id ? (await q('select name from owners where id=$1', [truck.owner_id]))[0]?.name : ''),
    extra: { ship_to: String(v.ship_to ?? '').trim(), ship_gstin: String(v.ship_gstin ?? '').trim().toUpperCase() },
    rr_no: rack?.rr_no, rack_date: rack?.rack_date, rack_seq: rack?.seq, freight_amt: freightAmt, unloading,
    balance: freightAmt == null ? null : round(freightAmt - adv + unloading, 2),
  };
  return NextResponse.json({
    bill: buildBill(cfg, d, 'PREVIEW'),
    product: product ? { id: product.id, name: product.name, print_name: product.print_name ?? '', hsn: product.hsn ?? '' } : null,
  });
}
