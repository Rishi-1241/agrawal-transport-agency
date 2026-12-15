import { q } from './db';
import { cookies } from 'next/headers';
import { COMPANY_LIST, cfgOf } from './config';
import { cleanTruck } from './normalize';
import type { Section } from './section';

// Company code from the cookie only (no DB). Used by the layout so the shell renders without a database round-trip.
export async function currentCompanyCode() {
  return cfgOf((await cookies()).get('co')?.value ?? COMPANY_LIST[0].code).code;
}

// A company's id never changes, so it is looked up once per process and reused (saves one DB round-trip per request).
const companyIds = new Map<string, Promise<number>>();
function companyId(code: string) {
  let p = companyIds.get(code);
  if (!p) {
    p = q<{ id: number }>('select id from companies where code=$1', [code]).then(r => r[0].id);
    p.catch(() => companyIds.delete(code)); // retry on the next request if the lookup failed
    companyIds.set(code, p);
  }
  return p;
}

export async function currentCompany() {
  const code = (await cookies()).get('co')?.value ?? COMPANY_LIST[0].code;
  const cfg = cfgOf(code);
  return { id: await companyId(cfg.code), code: cfg.code, cfg };
}

// Unloading ₹/bag: entry override → party (society ₹4) → DMO → company default (Master Data → Settings).
const UNL = 'coalesce(d.unloading_rate, pa.unloading_rate, dl.unloading_rate, dm.unloading_rate, c.unloading_rate)';
// Remaining balance = freight (rate × MT) − advance + unloading (bags × unloading ₹/bag). Blank when no freight rate is known.
export const CALC = {
 rate: 'coalesce(d.contract_rate, dm.rate)',
 unl_rate: UNL,
 freight: 'case when coalesce(d.contract_rate, dm.rate) is null then null else round(coalesce(d.contract_rate, dm.rate) * coalesce(d.qty_mt,0), 2) end',
 unloading: `round(coalesce(d.bags,0) * ${UNL}, 2)`,
 balance: `case when coalesce(d.contract_rate, dm.rate) is null then null else round(coalesce(d.contract_rate, dm.rate) * coalesce(d.qty_mt,0) - coalesce(d.advance,0) + coalesce(d.bags,0) * ${UNL}, 2) end`,
};
export const DISPATCH_SELECT = `
 d.*, to_char(d.dispatch_date,'YYYY-MM-DD') as dispatch_date,
 t.name as truck, p.name as product, coalesce(pa.name, dl.name, nullif(d.extra->>'ship_to','')) as party, /* PRIVATE: no party, the Ship To is the consignee */ dm.name as dmo, pl.name as place, dl.name as dlc, ow.name as owner, ow.phone as owner_phone,
 coalesce(p.print_name, p.name) as product_bill, p.hsn, coalesce(pa.category, 'DLC') as party_category, coalesce(pa.gstin, dl.gstin) as party_gstin, coalesce(pa.contact_name, dl.contact_name) as party_contact, coalesce(pa.contact_phone, dl.contact_phone) as party_phone,
 dm.print_name as dmo_print, dm.gstin as dmo_gstin, dl.contact_name as dlc_contact, dl.contact_phone as dlc_phone, r.rr_no,
 ${UNL} as unloading_rate_eff, coalesce(d.contract_rate, dm.rate) as eff_rate, ${CALC.freight} as freight_amt, ${CALC.unloading} as unloading, ${CALC.balance} as balance,
 r.name as rack_name, to_char(r.rack_date,'YYYY-MM-DD') as rack_date, r.seq as rack_seq`;
export const DISPATCH_JOIN = `
 from dispatches d left join racks r on r.id=d.rack_id join companies c on c.id=d.company_id
 left join masters t on t.id=d.truck_id left join masters p on p.id=d.product_id
 left join masters pa on pa.id=d.party_id left join masters dm on dm.id=d.dmo_id left join masters pl on pl.id=d.place_id
 left join masters dl on dl.id=d.dlc_id left join owners ow on ow.id=coalesce(d.owner_id, t.owner_id)`;

export const rackLabel = (r: { rack_date: string; seq: number; name?: string | null }) =>
  r.name || r.rack_date.split('-').reverse().join('-') + (r.seq > 1 ? ` #${r.seq}` : '');

export type SP = Record<string, string | undefined>;
export const PAGE = 50;
// Shared search for Records and Bills: rack, date range, free text.
export async function queryDispatches(companyId: number, sp: SP, all = false, builtyOnly = false, section?: Section) {
  const w = ['d.company_id=$1']; const p: any[] = [companyId];
  const add = (cond: string, v: any) => { p.push(v); w.push(cond.replace('?', `$${p.length}`)); };
  if (section) add('d.section=?', section);
 if (builtyOnly) w.push('exists (select 1 from builties bt where bt.dispatch_id=d.id)');
 if (sp.rack) add('d.rack_id=?', +sp.rack);
  if (sp.sale) add('d.sale_type=?', sp.sale);
 if (sp.dlc) add('d.dlc_id=?', +sp.dlc);
 if (sp.inv === 'pending') w.push("(d.invoice_no is null or d.invoice_no = '')");
  if (sp.inv === 'done') w.push("d.invoice_no <> ''");
  if (sp.from) add('d.dispatch_date>=?', sp.from);
  if (sp.to) add('d.dispatch_date<=?', sp.to);
  if (sp.q?.trim()) {
    const s = sp.q.trim(); p.push(`%${s}%`); const a = p.length; p.push(`%${cleanTruck(s)}%`); const b = p.length;
    w.push(`(pa.name ilike $${a} or dl.name ilike $${a} or t.name ilike $${b} or dm.name ilike $${a} or pl.name ilike $${a} or p.name ilike $${a} or d.chit_no ilike $${a} or d.lr_no::text ilike $${a} or d.invoice_no ilike $${a} or exists (select 1 from builties bx where bx.dispatch_id=d.id and (bx.builty_no::text ilike $${a} or bx.do_no ilike $${a})) or r.rr_no ilike $${a} or d.driver_name ilike $${a} or ow.name ilike $${a} or d.sale_type ilike $${a})`);
  }
  const page = Math.max(1, +(sp.page ?? 1));
  const where = w.join(' and ');
  const [rows, tot] = await Promise.all([
    q(`select ${DISPATCH_SELECT}, (select id from bills b where b.dispatch_id=d.id) as bill_id, (select builty_no from builties bt where bt.dispatch_id=d.id) as builty_no, (select id from builties bt where bt.dispatch_id=d.id) as builty_id, (select do_no from builties bt where bt.dispatch_id=d.id) as builty_do ${DISPATCH_JOIN} where ${where}
       order by ${all ? 'd.rack_id, d.dispatch_date, d.row_no nulls last, d.id' : 'd.dispatch_date desc, d.rack_id desc, d.row_no desc nulls last, d.id desc'} ${all ? '' : `limit ${PAGE} offset ${(page - 1) * PAGE}`}`, p),
    q(`select count(*)::int n, coalesce(sum(d.bags),0)::int bags, coalesce(sum(d.qty_mt),0) mt ${DISPATCH_JOIN} where ${where}`, p),
  ]);
  return { rows, page, total: tot[0] as { n: number; bags: number; mt: string } };
}
export const companyDlcs = (companyId: number) => q<{ id: number; label: string }>(`select id, name as label from masters where company_id=$1 and kind='dlc' order by use_count desc, name`, [companyId]);
export async function companyRacks(companyId: number) {
  return q<{ id: number; rack_date: string; seq: number; name: string | null; rr_no: string | null }>(
    `select id, to_char(rack_date,'YYYY-MM-DD') rack_date, seq, name, rr_no from racks where company_id=$1 order by rack_date desc, seq desc`, [companyId]);
}
