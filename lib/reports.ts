import { q } from './db';
import { CALC, DISPATCH_JOIN, type SP } from './queries';
import { cleanTruck } from './normalize';
import { cfgOf } from './config';
import { stockOf } from './calc';

export type Col = { k: string; label: string; t?: 'text' | 'int' | 'mt' | 'money' | 'date' | 'list'; sum?: boolean; href?: (r: any) => string | null };
export type Report = { title: string; hint: string; cols: Col[]; rows: any[]; noRate?: number };
export const REPORTS = [
  ['rack', 'Rack'], ['labour', 'Labour'], ['wagon', 'Wagon'], ['dmo', 'DMO'], ['party', 'Party / Society'], ['vehicle', 'Vehicle'], ['owner', 'Motor Malik'],
] as const;

// Shared dispatch filters (rack / dispatch-date range). Returns SQL conditions on alias d + params.
function dispatchWhere(co: number, sp: SP, extra: string[] = []) {
  const w = ['d.company_id=$1']; const p: any[] = [co];
  const add = (c: string, v: any) => { p.push(v); w.push(c.replace('?', `$${p.length}`)); };
  if (sp.rack) add('d.rack_id=?', +sp.rack);
  if (sp.from) add('d.dispatch_date>=?', sp.from);
  if (sp.to) add('d.dispatch_date<=?', sp.to);
  return { w, p, add, extra };
}
// Money columns used by party / vehicle / owner reports (balance counts only rows that have a freight rate).
const MONEY = `count(*)::int as trips, coalesce(sum(d.bags),0)::int as bags, coalesce(sum(d.qty_mt),0) as mt,
  sum(${CALC.freight}) as freight, coalesce(sum(d.advance),0) as advance, coalesce(sum(${CALC.unloading}),0) as unloading,
  sum(${CALC.balance}) as balance, count(*) filter (where ${CALC.rate} is null)::int as no_rate`;
const MCOLS: Col[] = [
  { k: 'trips', label: 'Trips', t: 'int', sum: true }, { k: 'bags', label: 'Bags', t: 'int', sum: true }, { k: 'mt', label: 'MT', t: 'mt', sum: true },
  { k: 'freight', label: 'Freight', t: 'money', sum: true }, { k: 'advance', label: 'Advance', t: 'money', sum: true },
  { k: 'unloading', label: 'Unloading', t: 'money', sum: true }, { k: 'balance', label: 'Remaining Balance', t: 'money', sum: true },
];
const HINT_BAL = 'Remaining balance = freight (rate × MT) − advance + unloading (bags × unloading ₹/bag: entry → party → DMO → company default). Rows without a DMO freight rate are left out of freight/balance.';

export async function runReport(kind: string, co: number, sp: SP): Promise<Report> {
  const text = sp.q?.trim();
  if (kind === 'rack') {
    const p: any[] = [co]; let w = 'r.company_id=$1';
    if (sp.from) { p.push(sp.from); w += ` and r.rack_date>=$${p.length}`; }
    if (sp.to) { p.push(sp.to); w += ` and r.rack_date<=$${p.length}`; }
    if (text) { p.push(`%${text}%`); w += ` and (r.name ilike $${p.length} or to_char(r.rack_date,'DD-MM-YYYY') like $${p.length})`; }
    const rows = await q(`select r.id, to_char(r.rack_date,'YYYY-MM-DD') as rack_date, r.seq, r.rr_qty_mt, r.rr_no, (select count(*) from rr_wagons w where w.rack_id=r.id)::int as wagons, (select sum(w.bags) from rr_wagons w where w.rack_id=r.id)::int as wag_bags,
        to_char(min(d.dispatch_date),'YYYY-MM-DD') as o_from, to_char(max(d.dispatch_date),'YYYY-MM-DD') as o_to, ${MONEY}
      from racks r join companies c on c.id=r.company_id left join dispatches d on d.rack_id=r.id left join masters dm on dm.id=d.dmo_id left join masters pa on pa.id=d.party_id left join masters dl on dl.id=d.dlc_id
      where ${w} group by r.id order by r.rack_date desc, r.seq desc`, p);
    const kg = cfgOf((await q<{ code: string }>('select code from companies where id=$1', [co]))[0]?.code).kgPerBag;
    for (const r of rows) { const s = stockOf(r.wag_bags, r.rr_qty_mt, r.bags, kg); r.in_bags = s.incoming; r.rem_bags = s.remaining; r.rem_mt = s.remaining == null ? null : +(s.remaining * kg / 1000).toFixed(3); r.rack = r.rack_date.split('-').reverse().join('-') + (r.seq > 1 ? ` #${r.seq}` : ''); r.out = r.o_from ? `${r.o_from.split('-').reverse().join('-')} → ${r.o_to.split('-').reverse().join('-')}` : ''; if (!r.o_from) r.trips = 0; }
    return { title: 'Rack Report', hint: 'Incoming = bags on the RR wagons (else RR MT ÷ bag weight). Outgoing = dispatched bags. Remaining = incoming − outgoing. ' + HINT_BAL, rows, cols: [{ k: 'rack', label: 'Rack arrival', href: r => `/racks/${r.id}` }, { k: 'out', label: 'Stock outgoing' },
      { k: 'rr_no', label: 'RR No.' }, { k: 'wagons', label: 'Wagons', t: 'int', sum: true }, { k: 'rr_qty_mt', label: 'Incoming MT (RR)', t: 'mt' }, { k: 'in_bags', label: 'Incoming bags', t: 'int', sum: true }, { k: 'bags', label: 'Outgoing bags', t: 'int', sum: true },
      { k: 'rem_bags', label: 'Remaining bags', t: 'int', sum: true }, { k: 'rem_mt', label: 'Remaining MT', t: 'mt', sum: true }, ...MCOLS.filter(c => c.k !== 'bags')] };
  }
  if (kind === 'wagon') {
  // one row per distinct RR wagon of the rack: quantity, bags used on data entry, bags left and status.
  // The "Loaded by" dropdown lists who loaded from it: labourer, bags and the truck chit no.
  const p: any[] = [co]; let w = 'r.company_id=$1';
  if (sp.rack) { p.push(+sp.rack); w += ` and r.id=$${p.length}`; }
  if (sp.from) { p.push(sp.from); w += ` and r.rack_date>=$${p.length}`; }
  if (sp.to) { p.push(sp.to); w += ` and r.rack_date<=$${p.length}`; }
  if (text) { p.push(`%${text}%`); w += ` and w.wagon_no ilike $${p.length}`; }
  const wagons = await q(`with used as (select d.rack_id, dl.wagon_no, sum(dl.bags)::int as used
    from dispatch_labour dl join dispatches d on d.id=dl.dispatch_id where d.company_id=$1 and dl.wagon_no is not null group by 1,2)
    select r.id as rack_id, to_char(r.rack_date,'YYYY-MM-DD') as rack_date, r.seq, w.wagon_no, w.bags, coalesce(u.used,0) as used
    from rr_wagons w join racks r on r.id=w.rack_id left join used u on u.rack_id=w.rack_id and u.wagon_no=w.wagon_no
    where ${w} order by r.rack_date desc, r.seq desc, w.sl_no nulls last, w.id`, p);
  const ents = await q(`select d.rack_id, dl.wagon_no, m.name as labourer, dl.bags, d.chit_no, to_char(d.dispatch_date,'DD-MM-YYYY') as dispatch_date
    from dispatch_labour dl join dispatches d on d.id=dl.dispatch_id join masters m on m.id=dl.labourer_id
    where d.company_id=$1 and dl.wagon_no is not null ${sp.rack ? 'and d.rack_id=$2' : ''} order by d.dispatch_date, d.id`, sp.rack ? [co, +sp.rack] : [co]);
  const loaded = new Map<string, any[]>();
  for (const e of ents) { const k = `${e.rack_id}|${e.wagon_no}`; loaded.set(k, [...(loaded.get(k) ?? []), e]); }
  const rows = wagons.map((r: any) => {
    const used = +r.used; const remaining = r.bags == null ? null : +r.bags - used;
    return {
      rack: r.rack_date.split('-').reverse().join('-') + (r.seq > 1 ? ` #${r.seq}` : ''), wagon_no: r.wagon_no, bags: r.bags, used, remaining,
      status: remaining == null ? '—' : remaining < 0 ? 'Over' : remaining === 0 ? 'Full' : 'Open', entries: loaded.get(`${r.rack_id}|${r.wagon_no}`) ?? [],
    };
  });
  return { title: 'Wagon Report', hint: 'Wagon bags = quantity on the RR wagon. Bags used = bags entered against the wagon on data entry. Bags left = wagon bags − bags used. Over = more bags entered than the wagon holds. Expand "Loaded by" for labourer, bags and truck chit no.', rows, cols: [
    { k: 'rack', label: 'Rack arrival' }, { k: 'wagon_no', label: 'Wagon No.' }, { k: 'bags', label: 'Wagon bags', t: 'int', sum: true },
    { k: 'used', label: 'Bags used', t: 'int', sum: true }, { k: 'remaining', label: 'Bags left', t: 'int', sum: true }, { k: 'status', label: 'Status' },
    { k: 'entries', label: 'Loaded by', t: 'list' }] };
}
if (kind === 'party' || kind === 'vehicle' || kind === 'owner' || kind === 'dmo') {
    const { w, p, add } = dispatchWhere(co, sp);
    const key = kind === 'party' ? 'coalesce(pa.name, dl.name)' : kind === 'dmo' ? "coalesce(dm.name,'(NO DMO / PRIVATE)')" : kind === 'vehicle' ? 't.name' : "coalesce(ow.name,'(NO OWNER)')";
    if (text) { p.push(`%${kind === 'vehicle' ? cleanTruck(text) : text}%`); w.push(`${key} ilike $${p.length}`); }
    if (sp.owner && (kind === 'vehicle' || kind === 'owner')) add(sp.owner === 'none' ? 'coalesce(d.owner_id, t.owner_id) is null' : 'coalesce(d.owner_id, t.owner_id)=?', sp.owner === 'none' ? undefined : +sp.owner);
    if (sp.owner === 'none') p.pop();
    const joins = DISPATCH_JOIN;
    const extraSel = kind === 'party' ? `, min(dm.name) as dmo, min(coalesce(pa.category, 'DLC')) as category, min(coalesce(pa.contact_phone, dl.contact_phone)) as phone, count(*) filter (where d.invoice_no is null or d.invoice_no='')::int as inv_pending`
 : kind === 'dmo' ? `, count(distinct d.party_id)::int as parties`
      : kind === 'vehicle' ? `, min(ow.name) as owner` : `, count(distinct d.truck_id)::int as vehicles`;
    const rows = await q(`select ${key} as name, ${MONEY}${extraSel} ${joins} where ${w.join(' and ')} group by 1 order by 1`, p);
    const cols: Col[] = kind === 'party'
      ? [{ k: 'name', label: 'Party / Society', href: r => `/records?q=${encodeURIComponent(r.name)}${sp.rack ? '&rack=' + sp.rack : ''}` }, { k: 'category', label: 'Type' }, { k: 'dmo', label: 'DMO (Markfed)' }, { k: 'phone', label: 'Contact' }, ...MCOLS, { k: 'inv_pending', label: 'Invoice pending', t: 'int', sum: true }]
      : kind === 'vehicle'
        ? [{ k: 'name', label: 'Vehicle No.', href: r => `/records?q=${encodeURIComponent(r.name)}` }, { k: 'owner', label: 'Motor Malik' }, ...MCOLS]
        : [{ k: 'name', label: 'Motor Malik (Owner)' }, { k: 'vehicles', label: 'Vehicles', t: 'int', sum: true }, ...MCOLS];
    for (const r of rows) { r.owner ??= ''; r.dmo ??= ''; r.category ??= ''; r.phone ??= ''; }
    return { title: `${kind === 'party' ? 'Party / Society' : kind === 'dmo' ? 'DMO' : kind === 'vehicle' ? 'Vehicle' : 'Motor Malik'} Report`, hint: kind === 'party' ? HINT_BAL : HINT_BAL + ' Motor malik = owner entered on the trip (else the vehicle owner in Master Data → Trucks).', rows, cols };
  }
  // labour: per rack × labourer; "By labourer" (g=labourer) rolls racks up
  const p: any[] = [co]; let w = 'r.company_id=$1';
  if (sp.rack) { p.push(+sp.rack); w += ` and r.id=$${p.length}`; }
  if (sp.from) { p.push(sp.from); w += ` and r.rack_date>=$${p.length}`; }
  if (sp.to) { p.push(sp.to); w += ` and r.rack_date<=$${p.length}`; }
  if (text) { p.push(`%${text}%`); w += ` and lb.name ilike $${p.length}`; }
  const rows = await q(`with ld as (select d.rack_id, l.labourer_id, sum(l.bags)::int loaded from dispatch_labour l join dispatches d on d.id=l.dispatch_id where d.company_id=$1 group by 1,2),
      pay as (select rack_id, labourer_id, coalesce(sum(amount) filter (where kind='payment'),0) paid, coalesce(sum(amount) filter (where kind='khuraki'),0) khuraki from labour_payments group by 1,2),
      keys as (select rack_id, labourer_id from ld union select rack_id, labourer_id from rack_labour union select rack_id, labourer_id from pay)
    select r.id as rack_id, to_char(r.rack_date,'YYYY-MM-DD') as rack_date, r.seq, lb.name as labourer, coalesce(lb.rate,0) as cost_per_bag, c.unloading_rate,
      coalesce(ld.loaded,0) as loaded, coalesce(ul.unloading_bags,0) as unloading_bags, coalesce(pay.paid,0) as paid, coalesce(pay.khuraki,0) as khuraki
    from keys k join racks r on r.id=k.rack_id join companies c on c.id=r.company_id join masters lb on lb.id=k.labourer_id
    left join ld on ld.rack_id=k.rack_id and ld.labourer_id=k.labourer_id left join rack_labour ul on ul.rack_id=k.rack_id and ul.labourer_id=k.labourer_id
    left join pay on pay.rack_id=k.rack_id and pay.labourer_id=k.labourer_id
    where ${w} order by r.rack_date desc, r.seq desc, lb.name`, p);
  let out: any[] = rows.map((r: any) => ({ ...r, rack: r.rack_date.split('-').reverse().join('-') + (r.seq > 1 ? ` #${r.seq}` : ''), loaded: +r.loaded, unloading_bags: +r.unloading_bags }));
  if (sp.g === 'labourer') {
    const m = new Map<string, any>();
    for (const r of out) { const a = m.get(r.labourer) ?? { labourer: r.labourer, cost_per_bag: r.cost_per_bag, unloading_rate: r.unloading_rate, loaded: 0, unloading_bags: 0, paid: 0, khuraki: 0, racks: 0 };
      a.loaded += r.loaded; a.unloading_bags += r.unloading_bags; a.paid += +r.paid; a.khuraki += +r.khuraki; a.racks++; m.set(r.labourer, a); }
    out = [...m.values()].sort((a, b) => a.labourer.localeCompare(b.labourer));
  }
  for (const r of out) { r.loading_cost = r.loaded * +r.cost_per_bag; r.unloading_cost = r.unloading_bags * +r.unloading_rate; r.total = r.loading_cost + r.unloading_cost; r.balance = r.total - +r.paid; }
  const cols: Col[] = [...(sp.g === 'labourer' ? [{ k: 'labourer', label: 'Labourer' } as Col, { k: 'racks', label: 'Racks', t: 'int' as const, sum: false }]
      : [{ k: 'rack', label: 'Rack', href: (r: any) => `/racks/${r.rack_id}/labour` } as Col, { k: 'labourer', label: 'Labourer' }]),
    { k: 'loaded', label: 'Bags loaded', t: 'int', sum: true }, { k: 'cost_per_bag', label: '₹/bag', t: 'money' }, { k: 'loading_cost', label: 'Loading cost', t: 'money', sum: true },
    { k: 'unloading_bags', label: 'Bags unloaded', t: 'int', sum: true }, { k: 'unloading_cost', label: 'Unloading cost', t: 'money', sum: true },
    { k: 'total', label: 'Total cost', t: 'money', sum: true }, { k: 'paid', label: 'Paid', t: 'money', sum: true }, { k: 'khuraki', label: 'Khuraki', t: 'money', sum: true },
    { k: 'balance', label: 'Balance', t: 'money', sum: true }];
  return { title: 'Labour Report', hint: 'Loading cost = bags loaded × labourer ₹/bag (Master Data → Labourers). Unloading cost = bags unloaded × unloading ₹/bag (Master Data → Settings). Balance = total cost − payments.', rows: out, cols };
}

export function totalsOf(rep: Report) {
  const t: Record<string, number> = {};
  for (const c of rep.cols) if (c.sum) t[c.k] = rep.rows.reduce((s, r) => s + (+r[c.k] || 0), 0);
  return t;
}
