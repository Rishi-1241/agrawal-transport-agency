import { CONTRACTOR, type BuiltyCol, type CompanyConfig } from './config';
import { fmtDate } from './normalize';
import { mobileDigits } from './mobile';
import type { Section } from './section';

// Builty (LR report) fields. Built from a dispatch row (DISPATCH_SELECT shape); the stored part is in `builties`.
export type BuiltyModel = {
 builtyNo: string; date: string; billTo: string; billGstin: string; partyName: string; motorMalik: string;
 driverName: string; driverMobile: string; partyContactNumber: string; consignor: string; consignorGstin: string; shipTo: string; shipGstin: string; saleType: string;
 doNo: string; truckNo: string; productCode: string; productName: string; hsn: string; advance: number | null; from: string; to: string;
 agencyName: string; agencyPhone: string; agencyAddress: string;
 // from the truck chit (always live, not stored on the builty)
 kgPerBag: number; chitNo: string; bags: number | null; qtyMt: number | null; dlc: string; rack: string;
 cols: BuiltyCol[]; // product table columns of the company (from config)
 section: Section; sectionCode: string; // GODOWN billties have no truck chit; their code (e.g. FV89) prints in its place
 // Hindi names from the masters (party/dlc and place), keyed by the English name. Print uses these first; Google is only the fallback.
 hi?: { party: Record<string, string>; place: Record<string, string> };
};
// How a DMO reads as Bill To on the builty: Markfed DMOs show as "MARKFED - {DMO}" instead of the long bill name.
export const MARKFED_PREFIX = 'MARKFED - ';
export const dmoLabel = (name?: string | null, print?: string | null) => (name && /MARKFED/i.test(print ?? '') ? MARKFED_PREFIX + name : print || name || '');
export const BUILTY_NOTE = 'पहुँच इस पर दें, मोहर अवश्य लगायें';
export const BUILTY_PAYMENT_NOTE = 'नोट :- 15 दिन के अन्दर पावती देकर भाड़ा प्राप्त कर लें अन्यथा कुल भाड़े का 10% काटा जायेगा।';
export const BUILTY_TERMS = [
 'माल टूटने, फूटने एवं बहने इत्यादि की जिम्मेदारी हमारी नहीं होगी।',
 'माल कम होने पर एक महीने के अंदर क्लेम प्रस्तुत करना होगा।',
 'माल की डिलीवरी देने के एक महीने बाद हमारी कोई जिम्मेदारी नहीं होगी।',
];
// RACK keeps its existing numbers (CIL-LR-00001). GODOWN has its own series, prefixed with the godown code (FV89-LR-00001), so the two never clash.
export const builtyLabel = (code: string, n: number, section: Section = 'RACK', sectionCode = '') => `${section === 'GODOWN' && sectionCode ? sectionCode : code}-LR-${String(n).padStart(5, '0')}`;
const numOrNull = (v: any) => (v == null || v === '' || isNaN(+v) ? null : +v);

export function buildBuilty(cfg: CompanyConfig, d: Record<string, any>, builtyNo: string, doNo = '', sectionCode = ''): BuiltyModel {
 return {
 builtyNo, date: d.dispatch_date ?? '',
 driverName: d.driver_name || '', driverMobile: d.driver_mobile || '', partyContactNumber: mobileDigits(d.extra?.party_contact_number) || mobileDigits(d.party_phone), consignor: d.extra?.consignor || cfg.billHeader.title, consignorGstin: cfg.billHeader.gstin, shipTo: d.extra?.ship_to || '', shipGstin: d.extra?.ship_gstin || (d.party ? d.party_gstin : '') || '', saleType: d.sale_type || '',
 // Bill To: same rule as the bill (DMO head / dealer / party)
 billTo: dmoLabel(d.dmo, d.dmo_print) || d.party || '', billGstin: d.bill_gstin || d.dmo_gstin || (!d.dmo ? d.party_gstin : '') || '',
 partyName: d.party || d.dlc || '', motorMalik: d.owner || '', doNo, truckNo: d.truck || '', productCode: d.product || '',
 // product code is printed in the top grid; the product line shows its name on the bill (e.g. COROMANDEL UREA) with its HSN
 productName: d.product_bill || d.product || '', hsn: d.hsn || '',
 advance: numOrNull(d.advance), from: d.from_place || '', to: d.place || d.party || d.dlc || '',
 agencyName: CONTRACTOR.name, agencyPhone: CONTRACTOR.contact, agencyAddress: CONTRACTOR.address,
 kgPerBag: cfg.kgPerBag, chitNo: d.chit_no || '', bags: numOrNull(d.bags), qtyMt: numOrNull(d.qty_mt), dlc: d.dlc || '',
 cols: cfg.builtyCols,
 section: d.section === 'GODOWN' ? 'GODOWN' : 'RACK', sectionCode,
 rack: d.rack_date ? fmtDate(d.rack_date) + (d.rack_seq > 1 ? ` #${d.rack_seq}` : '') : '',
 };
}
