import { CONTRACTOR, type CompanyConfig } from './config';
import { fmtDate } from './normalize';

// Builty (LR report) fields. Built from a dispatch row (DISPATCH_SELECT shape); the stored part is in `builties`.
export type BuiltyModel = {
 builtyNo: string; date: string; billTo: string; billGstin: string; partyName: string; motorMalik: string;
 driverMobile: string; consignor: string; consignorGstin: string; shipTo: string; shipGstin: string; saleType: string;
 doNo: string; truckNo: string; productCode: string; advance: number | null; from: string; to: string;
 agencyName: string; agencyPhone: string; agencyAddress: string;
 // from the truck chit (always live, not stored on the builty)
 kgPerBag: number; chitNo: string; bags: number | null; qtyMt: number | null; dlc: string; rack: string;
};
// How a DMO reads as Bill To on the builty: Markfed DMOs show as "MARKFED - {DMO}" instead of the long bill name.
export const MARKFED_PREFIX = 'MARKFED - ';
export const dmoLabel = (name?: string | null, print?: string | null) => (name && /MARKFED/i.test(print ?? '') ? MARKFED_PREFIX + name : print || name || '');
export const BUILTY_NOTE = 'पहुँच इस पर दें, मोहर अवश्य लगायें';
export const BUILTY_TERMS = [
 'माल टूटने, फूटने एवं बहने इत्यादि की जिम्मेदारी हमारी नहीं होगी।',
 'माल कम होने पर एक महीने के अंदर क्लेम प्रस्तुत करना होगा।',
 'माल की डिलीवरी देने के एक महीने बाद हमारी कोई जिम्मेदारी नहीं होगी।',
];
export const builtyLabel = (code: string, n: number) => `${code}-LR-${String(n).padStart(5, '0')}`;
const numOrNull = (v: any) => (v == null || v === '' || isNaN(+v) ? null : +v);

export function buildBuilty(cfg: CompanyConfig, d: Record<string, any>, builtyNo: string, doNo = ''): BuiltyModel {
 return {
 builtyNo, date: d.dispatch_date ?? '',
 driverMobile: d.driver_mobile || '', consignor: d.extra?.consignor || cfg.billHeader.title, consignorGstin: cfg.billHeader.gstin, shipTo: d.extra?.ship_to || '', shipGstin: d.extra?.ship_gstin || (d.party ? d.party_gstin : '') || '', saleType: d.sale_type || '',
 // Bill To: same rule as the bill (DMO head / dealer / party)
 billTo: dmoLabel(d.dmo, d.dmo_print) || d.party || '', billGstin: d.bill_gstin || d.dmo_gstin || (!d.dmo ? d.party_gstin : '') || '',
 partyName: d.party || d.dlc || '', motorMalik: d.owner || '', doNo, truckNo: d.truck || '', productCode: d.product || '',
 advance: numOrNull(d.advance), from: d.from_place || '', to: d.place || d.party || d.dlc || '',
 agencyName: CONTRACTOR.name, agencyPhone: CONTRACTOR.contact, agencyAddress: CONTRACTOR.address,
 kgPerBag: cfg.kgPerBag, chitNo: d.chit_no || '', bags: numOrNull(d.bags), qtyMt: numOrNull(d.qty_mt), dlc: d.dlc || '',
 rack: d.rack_date ? fmtDate(d.rack_date) + (d.rack_seq > 1 ? ` #${d.rack_seq}` : '') : '',
 };
}
