import { CONTRACTOR, SALE_LABEL, type CompanyConfig } from './config';
import { fmtDate } from './normalize';
import { fmtN, fmtMT, fmtMoney } from '../components/format';

export type BillModel = {
  title: string; companyGstin: string; billNo: string; saleType: string; date: string; rack: string;
  billTo: string; billGstin: string; shipTo: string; shipGstin: string; shipContact: string; rows: string[][];
};
// "NAGOD" / "NAGOD MARKFED" / "NAGOD MARKFED MARKFED" → "NAGOD MARKFED"
export const markfedName = (s: unknown) => { const n = String(s ?? '').trim().replace(/(\s+MARKFED)+$/i, ''); return n ? `${n} MARKFED` : ''; };
const RAW = new Set(['chit_no', 'lr_no', 'invoice_no', 'rr_no', 'hsn', 'driver_mobile', 'truck']);

// Single source for what a bill shows. `d` is a dispatch row (DISPATCH_SELECT shape) or a form preview built to the same shape.
export function buildBill(cfg: CompanyConfig, d: Record<string, any>, billNo: string): BillModel {
  // Bill To: SOCIETY / DLC → DMO head (Markfed); PRIVATE → dealer, else the party itself
  const billTo = d.dmo_print || d.dmo || d.party || '';
  const billGstin = d.bill_gstin || d.dmo_gstin || (!d.dmo ? d.party_gstin : '') || '';
  // DLC (Markfed centre) is printed once, in the DLC row, as "<NAME> MARKFED" (e.g. NAGOD MARKFED, never MARKFED MARKFED). Party / To never repeat it.
  const shipTo = d.party || '';
  const shipGstin = d.extra?.ship_gstin || (d.party ? d.party_gstin : '') || ''; // Ship To GSTIN (PRIVATE: typed; else the party's)
  const dlcText = markfedName(d.dlc);
  const v: Record<string, any> = { ...d, dlc: dlcText, to: d.place || shipTo };
  const rows = cfg.bill.map(f => {
    const raw = v[f.key];
    if (raw == null || raw === '' || (typeof raw === 'string' && !raw.trim())) return null;
    const val = f.money ? fmtMoney(raw) : /^-?\d+(\.\d+)?$/.test(String(raw)) && !RAW.has(f.key) ? (f.key === 'qty_mt' ? fmtMT(raw) : fmtN(raw)) : String(raw);
    return [f.label, val];
  }).filter(Boolean) as string[][];
  return {
    title: cfg.billHeader.title, companyGstin: cfg.billHeader.gstin, billNo, saleType: SALE_LABEL[d.sale_type] ?? d.sale_type ?? '',
    date: d.dispatch_date ? fmtDate(d.dispatch_date) : '', rack: d.rack_date ? fmtDate(d.rack_date) + (d.rack_seq > 1 ? ` #${d.rack_seq}` : '') : '',
    billTo, billGstin, shipTo, shipGstin, shipContact: [d.party_contact, d.party_phone].filter(Boolean).join(' · '), rows,
  };
}
export { CONTRACTOR };
