// Company-specific behaviour is configured HERE only. UI, bills, records and calculations read this.
import { num, round } from './normalize';

export type Kind = 'party' | 'dmo' | 'place' | 'truck' | 'product' | 'labourer' | 'dlc';
export type FieldDef = {
 key: string; label: string;
 type: 'text' | 'number' | 'date' | 'combo' | 'select';
 master?: Kind | 'owner' | 'driver'; // combo suggestions come from this master list (owner = Vehicle Owners table)
 options?: string[]; // select options
 extra?: boolean; // stored in dispatches.extra jsonb instead of a column
 computed?: boolean; // auto-calculated, but still editable
 size?: number; // grid width hint
 show?: string[]; // only shown for these sale types
};
type Vals = Record<string, any>;
export type Rule = { target: string; deps: string[]; fn: (v: Vals) => number | null };
export type BillRow = { key: string; label: string; money?: boolean };
export type CompanyConfig = {
 code: string; name: string; kgPerBag: number;
 billHeader: { title: string; gstin: string }; // company the transport is done for (printed on the bill)
 fields: FieldDef[]; // entry form (in order)
 columns: string[]; // records table
 bill: BillRow[]; // bill detail rows (empty ones are hidden). Labour is stored but never printed.
 builtyCols: BuiltyCol[]; // product table on the billty (LR): column order, heading, width %, number format
 rules: Rule[];
};
// One column of the billty product table. `key` must be a BuiltyModel field; `w` is the width in % (all columns should total 100).
export type BuiltyCol = { key: 'doNo' | 'productName' | 'hsn' | 'bags' | 'qtyMt' | 'advance'; label: string; w: number; fmt?: 'int' | 'mt' | 'money' };
export const BUILTY_PRODUCT_COLS: BuiltyCol[] = [
 { key: 'doNo', label: 'डी.ओ. नं.', w: 15 },
 { key: 'productName', label: 'प्रोडक्ट का नाम', w: 31 },
 { key: 'hsn', label: 'HSN Code', w: 15 },
 { key: 'bags', label: 'बोरी', w: 10, fmt: 'int' },
 { key: 'qtyMt', label: 'कुल वजन (मी.टन)', w: 15, fmt: 'mt' },
 { key: 'advance', label: 'Advance (₹)', w: 14, fmt: 'money' },
];

// ONE vocabulary for every screen (form, records, reports, bills, export). Same meaning → same word.
export const TERMS = {
 lr_no: 'LR No.', chit_no: 'Truck Chit No.', dispatch_date: 'Date', rr_no: 'RR No.', invoice_no: 'Invoice No. (SAP)',
 truck: 'Vehicle No.', owner: 'Motor Malik (Owner)', driver_name: 'Driver Name', driver_mobile: 'Driver Mobile',
 consignor: 'Consignor', party_contact_number: 'Party Contact No. (optional)', ship_to: 'Ship To (Private)', ship_gstin: 'Ship To GSTIN', sale_type: 'Sale Type', party: 'Party', dmo: 'Bill To (DMO / Dealer)', bill_gstin: 'Bill To GSTIN', dlc: 'DLC', place: 'To (Destination)', from_place: 'From',
 product: 'Product', bags: 'Qty (Bags)', qty_mt: 'Qty (MT)', contract_rate: 'Freight Rate (₹/MT)',
 freight_amt: 'Freight', advance: 'Advance', unloading_rate: 'Unloading (₹/bag)', unloading: 'Unloading', balance: 'Remaining Balance',
 distance: 'Distance (km)', rate: 'Rate', freight: 'Paid Rate', amount: 'Amount', labourer: 'Labourer',
} as const;
// SOCIETY: society list, bills to Satna/Panna DMO. PRIVATE: individual dealers (no societies). DLC: the Markfed centres (Nagod, Sherganj…) — bill to their DMO head.
// PG (P/G): party only. No DLC, no Ship To. The party defaults to PG_DEFAULT_PARTY.
export const SALE_TYPES = ['SOCIETY', 'PRIVATE', 'DLC', 'PG'];
export const SALE_LABEL: Record<string, string> = { SOCIETY: 'SOCIETY', PRIVATE: 'PRIVATE', DLC: 'DLC (MARKFED)', PG: 'P/G', ALL: 'ALL' };
export const PARTY_LABEL: Record<string, string> = { SOCIETY: 'Society', PRIVATE: 'Party (Private)', PG: 'Party', ALL: 'Party (All)' };
export const PG_DEFAULT_PARTY = 'BUFFER GODOWN SATNA';
// Data-entry only: 'ALL' lists every party from the DB; the saved sale type is then taken from the party's own category (see lib/dispatch.ts).
export const ENTRY_SALE_TYPES = [...SALE_TYPES, 'ALL'];
export const DEFAULT_FROM = 'SATNA';
export const CONTRACTOR = {
 name: 'AGRAWAL TRANSPORT AGENCY', role: 'H&T Contractor', address: '168, Ganpat Marg, Satna (485001)',
 contact: '9752476146, 9425812206', gstin: '23ACJPA5402F1ZC',
};
const F = (key: keyof typeof TERMS, d: Omit<FieldDef, 'key' | 'label'>): FieldDef => ({ key, label: TERMS[key], ...d });

const bagsToMt = (kg: number): Rule => ({ target: 'qty_mt', deps: ['bags'], fn: v => num(v.bags) == null ? null : round((num(v.bags)! * kg) / 1000) });

// Entry-form order (high level): Truck Chit No → Date → Product → Truck No → Qty → [Sale type filter] → Party → rest.
const top: FieldDef[] = [
 F('chit_no', { type: 'text' }),
 F('dispatch_date', { type: 'date' }),
 F('consignor', { type: 'text', size: 2, extra: true }), // defaults to the company (billHeader.title)
 F('product', { type: 'combo', master: 'product' }),
 F('truck', { type: 'combo', master: 'truck' }),
 F('bags', { type: 'number' }), // Qty (Bags); capped at MAX_BAGS
 F('qty_mt', { type: 'number', computed: true }), // Qty (MT), auto from bags
 F('from_place', { type: 'text' }),
 F('sale_type', { type: 'select', options: ENTRY_SALE_TYPES }),
 F('place', { type: 'combo', master: 'place' }),
 F('party', { type: 'combo', master: 'party', size: 2, show: ['SOCIETY', 'PG', 'ALL'] }), // PRIVATE has no party: Bill To + Ship To instead
 F('party_contact_number', { type: 'text', extra: true }), // optional, 10 digits when filled; pre-fills the billty
 F('dlc', { type: 'combo', master: 'dlc', size: 2, show: ['DLC', 'ALL'] }), // hidden for SOCIETY
 F('ship_to', { type: 'text', size: 2, extra: true, show: ['PRIVATE', 'ALL'] }), // PRIVATE only: typed manually; comes before Bill To
 F('ship_gstin', { type: 'text', extra: true, show: ['PRIVATE', 'ALL'] }), // GSTIN of the Ship To (PRIVATE)
 F('dmo', { type: 'combo', master: 'dmo', size: 2 }),
 F('bill_gstin', { type: 'text' }),
];
const vehicle: FieldDef[] = [
 F('owner', { type: 'combo', master: 'owner', size: 2 }),
 F('driver_name', { type: 'combo', master: 'driver' }),
 F('driver_mobile', { type: 'text' }),
];
export const MAX_BAGS = 999;
// Products retired from data entry (kept in Master Data because past dispatches reference them).
export const RETIRED_PRODUCTS = ['UREA', 'UREAG', 'UREAP', 'GUREA', 'PUREA'];
export const retiredProduct = (name: string) => RETIRED_PRODUCTS.includes(name.replace(/\s/g, '').toUpperCase());
// Bill rows shared by both companies (order = print order)
const billTop: BillRow[] = [
 { key: 'lr_no', label: TERMS.lr_no }, { key: 'chit_no', label: TERMS.chit_no }, { key: 'rr_no', label: TERMS.rr_no }, { key: 'invoice_no', label: 'Invoice No.' },
 { key: 'truck', label: TERMS.truck }, { key: 'driver_name', label: TERMS.driver_name }, { key: 'driver_mobile', label: TERMS.driver_mobile }, { key: 'owner', label: 'Motor Malik' },
 { key: 'from_place', label: TERMS.from_place }, { key: 'to', label: 'To' }, { key: 'dlc', label: TERMS.dlc },
 { key: 'product_bill', label: TERMS.product }, { key: 'hsn', label: 'HSN Code' }, { key: 'bags', label: TERMS.bags }, { key: 'qty_mt', label: TERMS.qty_mt },
];

export const COMPANIES: Record<string, CompanyConfig> = {
  CIL: {
 code: 'CIL', name: 'CIL', kgPerBag: 45,
 billHeader: { title: 'COROMANDEL INTERNATIONAL LIMITED', gstin: '23AAACC7852K1ZL' },
 fields: [
 ...top, ...vehicle,
 F('contract_rate', { type: 'number' }), F('unloading_rate', { type: 'number' }),
 ],
 columns: ['lr_no', 'chit_no', 'dispatch_date', 'sale_type', 'truck', 'product', 'party', 'dmo', 'bags', 'qty_mt', 'advance', 'unloading', 'balance', 'invoice_no'],
 bill: [...billTop, { key: 'advance', label: TERMS.advance, money: true }],
 builtyCols: BUILTY_PRODUCT_COLS,
 rules: [bagsToMt(45)], // Qty (MT) is computed from bags only; it is not editable
 },
 KHPL: {
 code: 'KHPL', name: 'KHPL (Annadata)', kgPerBag: 50,
 billHeader: { title: 'KHPL (ANNADATA)', gstin: '' }, // TODO placeholder: KHPL GSTIN
 fields: [
 ...top, ...vehicle,
 F('distance',{ type: 'number' }), F('rate', { type: 'number' }), F('freight', { type: 'number', computed: true }),
 F('contract_rate', { type: 'number' }), F('amount', { type: 'number', computed: true }),
 F('unloading_rate', { type: 'number' }),
 ],
 columns: ['lr_no', 'chit_no', 'dispatch_date', 'sale_type', 'truck', 'product', 'dmo', 'party', 'place', 'bags', 'qty_mt', 'contract_rate', 'advance', 'unloading', 'balance', 'invoice_no'],
 bill: [...billTop,
 { key: 'distance', label: TERMS.distance }, { key: 'rate', label: TERMS.rate, money: true }, { key: 'freight', label: TERMS.freight, money: true },
 { key: 'contract_rate', label: TERMS.contract_rate, money: true }, { key: 'freight_amt', label: TERMS.freight_amt, money: true }, { key: 'amount', label: TERMS.amount, money: true },
 { key: 'advance', label: TERMS.advance, money: true }, { key: 'unloading', label: TERMS.unloading, money: true }, { key: 'balance', label: TERMS.balance, money: true }],
 builtyCols: BUILTY_PRODUCT_COLS,
 // bags = 20 x MT (50 kg bags). Freight = distance x rate x MT. Amount = contract rate x MT + freight.
 rules: [
 bagsToMt(50),
 { target: 'freight', deps: ['distance', 'rate', 'qty_mt'], fn: v => num(v.distance) == null || num(v.rate) == null || num(v.qty_mt) == null ? null : round(num(v.distance)! * num(v.rate)! * num(v.qty_mt)!, 2) },
 { target: 'amount', deps: ['contract_rate', 'qty_mt', 'freight'], fn: v => num(v.contract_rate) == null || num(v.qty_mt) == null ? null : round(num(v.contract_rate)! * num(v.qty_mt)! + (num(v.freight) ?? 0), 2) },
 ],
 },
};
export const COMPANY_LIST = Object.values(COMPANIES);
export const cfgOf = (code: string) => COMPANIES[code] ?? COMPANIES.CIL;
// DB columns of dispatches that hold a numeric value
// Labels for table columns that are not entry-form fields (read-only / derived).
export const columnLabel = (cfg: CompanyConfig, key: string) => cfg.fields.find(f => f.key === key)?.label ?? (TERMS as Record<string, string>)[key] ?? key;
export const NUM_COLS = ['bags', 'qty_mt', 'advance', 'distance', 'rate', 'contract_rate', 'freight', 'amount', 'unloading_rate'];
export const TEXT_COLS = ['chit_no', 'remarks', 'driver_name', 'driver_mobile', 'from_place', 'bill_gstin']; // lr_no auto, invoice_no from SAP
export const MASTER_FIELDS: Record<string, Kind> = { truck: 'truck', product: 'product', party: 'party', dmo: 'dmo', place: 'place', dlc: 'dlc' };

// Labourers as they appear in the Excel sheets (column order). Always present in Master Data and in every labour dropdown.
export const LABOURERS = ['LALA', 'LALCHAND', 'RAMPRASAD', 'LALLU', 'RAMNATH', 'BAIJNATH', 'THAKURDIN', 'RAMVISHWAS', 'LALU'];
// Products always offered (and pre-selected) when creating a rack, per company. Others come from the product master.
export const DEFAULT_PRODUCTS: Record<string, string[]> = { CIL: ['KKN45PUREA', 'KKN45GUREA'], KHPL: [] };
