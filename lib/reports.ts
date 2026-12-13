import { q } from './db';
import { CALC, DISPATCH_JOIN, type SP } from './queries';
import { cfgOf } from './config';
import { stockOf } from './calc';

export type Col = {
  k: string; label: string; t?: 'text' | 'int' | 'mt' | 'money' | 'pct' | 'list'; sum?: boolean; href?: (r: any) => string | null;
  indent?: boolean;                     // text column: indent by row.level (hierarchy reports)
  unit?: string; fmt?: (e: any) => string; // 'list' column: summary noun ("day") and one-line text of each entry
};
export type Kpi = { label: string; value: number | string | null; t?: 'int' | 'mt' | 'money' | 'pct' | 'text' };
export type Report = {
  title: string; hint: string; cols: Col[]; rows: any[]; noRate?: number;
  kpis?: Kpi[]; warn?: string[];        // headline numbers above the table; data-quality notes
  totalRows?: (r: any) => boolean;      // which rows count in the Total line (hierarchy: top level only)
};
export const REPORTS = [
  ['rack', 'Rack'], ['day', 'Day-wise'], ['dmo', 'DMO / Party'], ['labour', 'Labour'], ['wagon', 'Wagon'], ['product', 'Product'], ['owner', 'Motor Malik'],
] as const;
// Old report links (Party, Vehicle) now live inside DMO / Party and Motor Malik.
export const REPORT_ALIAS: Record<string, string> = { party: 'dmo', vehicle: 'owner' };

const dmy = (s: string) => s.split('-').reverse().join('-');
const tag = (date: string, seq: number) => dmy(date) + (seq > 1 ? ` #${seq}` : '');
const num = (v: any) => (v == null ? null : +v);
const addN = (a: number | null, b: any) => (b == null ? a : (a ?? 0) + +b);
const bagsTxt = (v: any) => (+v).toLocaleString('en-IN');
const INV_PENDING = "(d.invoice_no is null or d.invoice_no='')";

// Shared dispatch filters (rack / sale type / dispatch-date range). Returns SQL conditions on alias d + params.
function dispatchWhere(co: number, sp: SP) {
  const w = ['d.company_id=$1']; const p: any[] = [co];
  const add = (c: string, v: any) => { p.push(v); w.push(c.replace('?', `$${p.length}`)); };
  add('d.section=?', sp.sec === 'GODOWN' ? 'GODOWN' : 'RACK');
  if (sp.rack) add('d.rack_id=?', +sp.rack);
  if (sp.sale) add('d.sale_type=?', sp.sale);
  if (sp.from) add('d.dispatch_date>=?', sp.from);
  if (sp.to) add('d.dispatch_date<=?', sp.to);
  return { w, p, add };
}
// Money columns (balance counts only rows that have a freight rate).
const MONEY = `count(*)::int as trips, coalesce(sum(d.bags),0)::int as bags, coalesce(sum(d.qty_mt),0) as mt,
  sum(${CALC.freight}) as freight, coalesce(sum(d.advance),0) as advance, coalesce(sum(${CALC.unloading}),0) as unloading,
  sum(${CALC.balance}) as balance, count(*) filter (where ${CALC.rate} is null)::int as no_rate, count(*) filter (where ${INV_PENDING})::int as inv_pending`;
const MCOLS: Col[] = [
  { k: 'trips', label: 'Trips', t: 'int', sum: true }, { k: 'bags', label: 'Bags', t: 'int', sum: true }, { k: 'mt', label: 'MT', t: 'mt', sum: true },
  { k: 'freight', label: 'Freight', t: 'money', sum: true }, { k: 'advance', label: 'Advance', t: 'money', sum: true },
  { k: 'unloading', label: 'Unloading', t: 'money', sum: true }, { k: 'balance', label: 'Remaining Balance', t: 'money', sum: true },
];
const HINT_BAL = 'Remaining balance = freight (rate × MT) − advance + unloading (bags × unloading ₹/bag: entry → party → DLC → DMO → company default). Trips without a DMO freight rate are left out of freight/balance.';

const dayLine = (e: any) => `${dmy(e.day)}${e.rack && e.rack !== 'Godown' ? ` (${e.rack})` : ''} — ${e.trips} trip${e.trips === 1 ? '' : 's'} · ${bagsTxt(e.bags)} bags · ${(+e.mt).toFixed(3)} MT`;
const kpiTotals = (rep: Report, spec: [string, string, Kpi['t']][]) => {
  const t = totalsOf(rep); rep.kpis = spec.map(([label, k, ty]) => ({ label, value: t[k] ?? 0, t: ty }));
};

export async function runReport(kind: string, co: number, sp: SP): Promise<Report> {
  kind = REPORT_ALIAS[kind] ?? kind;
  const godown = sp.sec === 'GODOWN';           // P/G Godown section: no rack, wagons or labour, so only the dispatch-based reports apply
  if (godown && (kind === 'rack' || kind === 'labour' || kind === 'wagon')) kind = 'day';
  const run = await runKind(kind, co, sp, godown);
  if (godown) run.title = 'P/G Godown ' + run.title;
  return run;
}

async function runKind(kind: string, co: number, sp: SP, godown: boolean): Promise<Report> {
  const text = sp.q?.trim();
  const kg = () => q<{ code: string }>('select code from companies where id=$1', [co]).then(r => cfgOf(r[0]?.code).kgPerBag);

  // ───────────────────────── RACK: one row per rack, day-by-day drill-down ─────────────────────────
  if (kind === 'rack') {
    const p: any[] = [co]; let w = 'r.company_id=$1';
    if (sp.from) { p.push(sp.from); w += ` and r.rack_date>=$${p.length}`; }
    if (sp.to) { p.push(sp.to); w += ` and r.rack_date<=$${p.length}`; }
    if (text) { p.push(`%${text}%`); w += ` and (r.name ilike $${p.length} or to_char(r.rack_date,'DD-MM-YYYY') like $${p.length})`; }
    const [rows, kgBag] = await Promise.all([q(`select r.id, to_char(r.rack_date,'YYYY-MM-DD') as rack_date, r.seq, r.rr_qty_mt, r.rr_no, (select count(*) from rr_wagons w where w.rack_id=r.id)::int as wagons, (select sum(w.bags) from rr_wagons w where w.rack_id=r.id)::int as wag_bags,
        to_char(min(d.dispatch_date),'YYYY-MM-DD') as o_from, to_char(max(d.dispatch_date),'YYYY-MM-DD') as o_to, count(distinct d.dispatch_date)::int as days, count(distinct coalesce(d.party_id, d.dlc_id))::int as consignees,
        count(d.id)::int as trips, coalesce(sum(d.bags),0)::int as bags, coalesce(sum(d.qty_mt),0) as mt,
        sum(${CALC.freight}) as freight, coalesce(sum(d.advance),0) as advance, coalesce(sum(${CALC.unloading}),0) as unloading,
        sum(${CALC.balance}) as balance, count(d.id) filter (where ${CALC.rate} is null)::int as no_rate, count(d.id) filter (where ${INV_PENDING})::int as inv_pending
      from racks r join companies c on c.id=r.company_id left join dispatches d on d.rack_id=r.id left join masters dm on dm.id=d.dmo_id left join masters pa on pa.id=d.party_id left join masters dl on dl.id=d.dlc_id
      where ${w} group by r.id order by r.rack_date desc, r.seq desc`, p), kg()]);
    const ids = rows.map((r: any) => r.id);
    const dayRows = ids.length ? await q(`select d.rack_id, to_char(d.dispatch_date,'YYYY-MM-DD') as day, count(*)::int as trips, coalesce(sum(d.bags),0)::int as bags, coalesce(sum(d.qty_mt),0) as mt
      from dispatches d where d.rack_id = any($1::int[]) group by 1,2 order by 2`, [ids]) : [];
    const byRack = new Map<number, any[]>();
    for (const d of dayRows) byRack.set(d.rack_id, [...(byRack.get(d.rack_id) ?? []), d]);
    for (const r of rows) {
      const s = stockOf(r.wag_bags, r.rr_qty_mt, r.bags, kgBag);
      r.in_bags = s.incoming; r.rem_bags = s.remaining; r.rem_mt = s.remaining == null ? null : +(s.remaining * kgBag / 1000).toFixed(3);
      r.pct = s.incoming ? +(r.bags / s.incoming * 100).toFixed(1) : null;
      r.rack = tag(r.rack_date, r.seq); r.out = r.o_from ? `${dmy(r.o_from)} → ${dmy(r.o_to)}` : '';
      r.daylist = byRack.get(r.id) ?? [];
    }
    const noRate = rows.reduce((s: number, r: any) => s + r.no_rate, 0), pend = rows.reduce((s: number, r: any) => s + r.inv_pending, 0);
    const rep: Report = { title: 'Rack Report', hint: 'Incoming = bags on the RR wagons (else RR MT ÷ bag weight). Outgoing = dispatched bags. Remaining = incoming − outgoing. Expand "Day-wise" to see each dispatch day of the rack (full detail in the Day-wise report). ' + HINT_BAL, rows,
      warn: [noRate && `${noRate} trip${noRate === 1 ? '' : 's'} have no freight rate (DMO rate missing) — their freight and balance are not counted.`, pend && `${pend} trip${pend === 1 ? '' : 's'} still have no invoice number.`].filter(Boolean) as string[],
      cols: [{ k: 'rack', label: 'Rack arrival', href: r => `/racks/${r.id}` }, { k: 'out', label: 'Stock outgoing' }, { k: 'days', label: 'Days', t: 'int' },
        { k: 'rr_no', label: 'RR No.' }, { k: 'wagons', label: 'Wagons', t: 'int', sum: true }, { k: 'rr_qty_mt', label: 'Incoming MT (RR)', t: 'mt' }, { k: 'in_bags', label: 'Incoming bags', t: 'int', sum: true }, { k: 'bags', label: 'Outgoing bags', t: 'int', sum: true },
        { k: 'rem_bags', label: 'Remaining bags', t: 'int', sum: true }, { k: 'rem_mt', label: 'Remaining MT', t: 'mt', sum: true }, { k: 'pct', label: 'Dispatched %', t: 'pct' }, { k: 'consignees', label: 'Parties / DLCs', t: 'int' },
        ...MCOLS.filter(c => c.k !== 'bags'), { k: 'inv_pending', label: 'Invoice pending', t: 'int', sum: true },
        { k: 'daylist', label: 'Day-wise', t: 'list', unit: 'day', fmt: dayLine }] };
    kpiTotals(rep, [['Racks', '_n', 'int'], ['Incoming bags', 'in_bags', 'int'], ['Outgoing bags', 'bags', 'int'], ['Remaining bags', 'rem_bags', 'int'], ['Freight', 'freight', 'money'], ['Remaining balance', 'balance', 'money']]);
    rep.kpis![0].value = rows.length;
    return rep;
  }

  // ───────────────────────── DAY-WISE: rack × date — labour, stock, who got how much ─────────────────────────
  if (kind === 'day') {
    const p: any[] = [co, godown ? 'GODOWN' : 'RACK']; const w = ['d.company_id=$1', 'd.section=$2'];
    if (sp.rack) { p.push(+sp.rack); w.push(`d.rack_id=$${p.length}`); }
    if (sp.sale) { p.push(sp.sale); w.push(`d.sale_type=$${p.length}`); }
    if (text) { p.push(`%${text}%`); w.push(`(dm.name ilike $${p.length} or dl.name ilike $${p.length} or pa.name ilike $${p.length})`); }
    const W = w.join(' and ');
    const D = `to_char(d.dispatch_date,'YYYY-MM-DD')`;
    const rp: any[] = [co]; let rw = 'r.company_id=$1'; if (sp.rack) { rp.push(+sp.rack); rw += ' and r.id=$2'; }
    const [days, lab, to, racks, kgBag] = await Promise.all([
      q(`select d.rack_id, ${D} as day, ${MONEY}, count(distinct coalesce(d.party_id, d.dlc_id))::int as consignees, count(distinct d.dmo_id)::int as dmos, count(distinct d.truck_id)::int as trucks
        ${DISPATCH_JOIN} where ${W} group by 1,2 order by 2`, p),
      q(`select d.rack_id, ${D} as day, lb.name as labourer, sum(l.bags)::int as bags, array_agg(distinct l.wagon_no) filter (where l.wagon_no is not null) as wagons
        ${DISPATCH_JOIN} join dispatch_labour l on l.dispatch_id=d.id join masters lb on lb.id=l.labourer_id where ${W} group by 1,2,3 order by 4 desc`, p),
      q(`select d.rack_id, ${D} as day, coalesce(nullif(concat_ws(' › ', dm.name, dl.name, coalesce(pa.name, nullif(d.ship_to,''))), ''), '(no consignee)') as who, sum(d.bags)::int as bags
        ${DISPATCH_JOIN} where ${W} group by 1,2,3 order by 4 desc`, p),
      q(`select r.id, to_char(r.rack_date,'YYYY-MM-DD') as rack_date, r.seq, r.rr_qty_mt, (select sum(w.bags) from rr_wagons w where w.rack_id=r.id)::int as wag_bags from racks r where ${rw} order by r.rack_date desc, r.seq desc`, rp), kg(),
    ]);
    const key = (r: any) => `${r.rack_id ?? 'g'}|${r.day}`;
    const labBy = new Map<string, any[]>(), toBy = new Map<string, any[]>();
    for (const l of lab) labBy.set(key(l), [...(labBy.get(key(l)) ?? []), l]);
    for (const t of to) toBy.set(key(t), [...(toBy.get(key(t)) ?? []), t]);
    const exact = !sp.sale && !text; // running stock only makes sense when no filter hides part of the dispatches
    const rows: any[] = []; const racksOrdered: any[] = [...racks, { id: null, rack_date: '', seq: 1 }];
    for (const rk of racksOrdered) {
      const mine = days.filter((d: any) => d.rack_id === rk.id); if (!mine.length) continue;
      const incoming = rk.id == null ? null : stockOf(rk.wag_bags, rk.rr_qty_mt, 0, kgBag).incoming;
      let cum = 0;
      mine.forEach((d: any, i: number) => {
        const opening = incoming == null || !exact ? null : incoming - cum; cum += d.bags;
        rows.push({ ...d, rack: rk.id == null ? 'Godown' : tag(rk.rack_date, rk.seq), date: dmy(d.day), day_no: rk.id == null ? '' : `Day ${i + 1}`, opening, closing: opening == null ? null : opening - d.bags,
          labourers: (labBy.get(key(d)) ?? []).length, labour: labBy.get(key(d)) ?? [], to: toBy.get(key(d)) ?? [] });
      });
    }
    const out = rows.filter(r => (!sp.from || r.day >= sp.from) && (!sp.to || r.day <= sp.to));
    const rep: Report = { title: 'Day-wise Report', hint: 'One row per rack per dispatch day: what went out, which labourers loaded it, and which DMO › DLC › party it went to. Opening/closing stock = rack incoming bags minus bags dispatched up to that day (hidden when a sale-type or search filter is on). Day 1/2/3 counts the dispatch days of that rack. ' + HINT_BAL, rows: out,
      cols: [{ k: 'rack', label: 'Rack', href: r => (r.rack_id ? `/racks/${r.rack_id}` : null) }, { k: 'date', label: 'Date' }, { k: 'day_no', label: 'Day' },
        { k: 'opening', label: 'Opening stock', t: 'int' }, { k: 'trips', label: 'Trips', t: 'int', sum: true }, { k: 'bags', label: 'Bags out', t: 'int', sum: true }, { k: 'mt', label: 'MT', t: 'mt', sum: true }, { k: 'closing', label: 'Closing stock', t: 'int' },
        { k: 'labourers', label: 'Labourers', t: 'int' }, { k: 'dmos', label: 'DMOs', t: 'int' }, { k: 'consignees', label: 'Parties / DLCs', t: 'int' }, { k: 'trucks', label: 'Vehicles', t: 'int' },
        { k: 'freight', label: 'Freight', t: 'money', sum: true }, { k: 'balance', label: 'Remaining Balance', t: 'money', sum: true }, { k: 'inv_pending', label: 'Invoice pending', t: 'int', sum: true },
        { k: 'labour', label: 'Labour', t: 'list', unit: 'labourer', fmt: e => `${e.labourer} — ${bagsTxt(e.bags)} bags${e.wagons?.length ? ` · wagon ${e.wagons.join(', ')}` : ''}` },
        { k: 'to', label: 'Dispatched to', t: 'list', unit: 'destination', fmt: e => `${e.who} — ${bagsTxt(e.bags)} bags` }] };
    if (godown) { rep.cols = rep.cols.filter(c => !['rack', 'day_no', 'opening', 'closing', 'labourers', 'labour'].includes(c.k)); rep.hint = 'One row per dispatch day from the P/G Godown: trips, bags, MT, vehicles and which DMO › party it went to. (No rack stock or labour in the godown.) ' + HINT_BAL; }
    const distinctDays = new Set(out.map(r => r.day)).size;
    rep.kpis = [{ label: 'Dispatch days', value: distinctDays, t: 'int' }, { label: 'Trips', value: out.reduce((s, r) => s + r.trips, 0), t: 'int' }, { label: 'Bags out', value: out.reduce((s, r) => s + r.bags, 0), t: 'int' },
      { label: 'Avg bags / day', value: distinctDays ? Math.round(out.reduce((s, r) => s + r.bags, 0) / distinctDays) : 0, t: 'int' }];
    return rep;
  }

  // ───────────────────────── DMO / PARTY: one tree  DMO › DLC › Party / Society ─────────────────────────
  if (kind === 'dmo') {
    const { w, p } = dispatchWhere(co, sp);
    const PARTY = "coalesce(pa.name, nullif(d.ship_to,''), nullif(d.extra->>'ship_to',''))";
    if (text) { p.push(`%${text}%`); w.push(`(dm.name ilike $${p.length} or dl.name ilike $${p.length} or ${PARTY} ilike $${p.length})`); }
    const leaf = await q(`select dm.name as dmo, dl.name as dlc, ${PARTY} as party, min(d.sale_type) as sale, to_char(d.dispatch_date,'YYYY-MM-DD') as day, d.rack_id,
        case when d.rack_id is null then 'Godown' else to_char(min(r.rack_date),'DD-MM-YYYY') || case when min(r.seq)>1 then ' #' || min(r.seq) else '' end end as rack, ${MONEY}
      ${DISPATCH_JOIN} where ${w.join(' and ')} group by dm.name, dl.name, ${PARTY}, d.dispatch_date, d.rack_id`, p);

    type Agg = { trips: number; bags: number; mt: number; freight: number | null; advance: number; unloading: number; balance: number | null; no_rate: number; inv_pending: number;
      racks: Set<string>; sale: Set<string>; days: Map<string, { day: string; rack: Set<string>; trips: number; bags: number; mt: number }> };
    const mk = (): Agg => ({ trips: 0, bags: 0, mt: 0, freight: null, advance: 0, unloading: 0, balance: null, no_rate: 0, inv_pending: 0, racks: new Set(), sale: new Set(), days: new Map() });
    const feed = (a: Agg, r: any) => {
      a.trips += r.trips; a.bags += r.bags; a.mt += +r.mt; a.freight = addN(a.freight, r.freight); a.advance += +r.advance; a.unloading += +r.unloading; a.balance = addN(a.balance, r.balance);
      a.no_rate += r.no_rate; a.inv_pending += r.inv_pending; a.racks.add(r.rack); if (r.sale) a.sale.add(r.sale);
      const d = a.days.get(r.day) ?? { day: r.day, rack: new Set<string>(), trips: 0, bags: 0, mt: 0 }; d.rack.add(r.rack); d.trips += r.trips; d.bags += r.bags; d.mt += +r.mt; a.days.set(r.day, d);
    };
    type Node = { agg: Agg; kids: Map<string, Node> };
    const node = (): Node => ({ agg: mk(), kids: new Map() });
    const child = (n: Node, k: string) => { let c = n.kids.get(k); if (!c) { c = node(); n.kids.set(k, c); } return c; };
    const root = node(); const parties = new Set<string>(), dlcs = new Set<string>();
    for (const r of leaf) {
      feed(root.agg, r); const dmoN = r.dmo ?? '(NO DMO)'; const a = child(root, dmoN); feed(a.agg, r);
      // level 2: DLC (or straight to the party when the sale has no DLC); level 3: party under the DLC
      const lvl2 = r.dlc ?? (r.party ?? '(no party / DLC)'); const b = child(a, r.dlc ? 'D:' + lvl2 : 'P:' + lvl2); feed(b.agg, r);
      if (r.dlc) { dlcs.add(r.dlc); const c = child(b, r.party ?? '(DLC direct sale)'); feed(c.agg, r); }
      if (r.party) parties.add(r.party);
    }
    const grand = root.agg.bags || 1; const rows: any[] = [];
    const sortKids = (n: Node) => [...n.kids.entries()].sort((x, y) => (x[0].startsWith('(NO') ? 1 : 0) - (y[0].startsWith('(NO') ? 1 : 0) || y[1].agg.bags - x[1].agg.bags || x[0].localeCompare(y[0]));
    const push = (name: string, level: number, kindLabel: string, a: Agg) => {
      const dl = [...a.days.values()].sort((x, y) => x.day.localeCompare(y.day)).map(d => ({ ...d, rack: [...d.rack].join(', ') }));
      rows.push({ name, level, kind: kindLabel, sale: [...a.sale].join(' / '), share: +(a.bags / grand * 100).toFixed(1), trips: a.trips, bags: a.bags, mt: a.mt, freight: a.freight, advance: a.advance, unloading: a.unloading, balance: a.balance,
        no_rate: a.no_rate, inv_pending: a.inv_pending, racks: a.racks.size, first: dl[0] ? dmy(dl[0].day) : '', last: dl.length ? dmy(dl[dl.length - 1].day) : '', daylist: dl });
    };
    for (const [dName, dn] of sortKids(root)) {
      push(dName, 0, 'DMO', dn.agg);
      for (const [k, bn] of sortKids(dn)) {
        const isDlc = k.startsWith('D:'); push(k.slice(2), 1, isDlc ? 'DLC' : 'Party', bn.agg);
        if (isDlc) for (const [pName, pn] of sortKids(bn)) push(pName, 2, 'Party', pn.agg);
      }
    }
    const rep: Report = { title: 'DMO / Party Report', totalRows: r => r.level === 0,
      hint: 'Tree: DMO (bill-to) › DLC centre › party / society. Each level adds up everything below it; the Total line counts DMOs only. Expand "Day-wise" on any line to see on which dates and from which rack the stock went there. Private sales appear under their dealer (bill-to) directly. ' + HINT_BAL, rows,
      warn: [root.agg.no_rate && `${root.agg.no_rate} trip${root.agg.no_rate === 1 ? '' : 's'} have no freight rate — freight and balance exclude them.`, root.agg.inv_pending && `${root.agg.inv_pending} trip${root.agg.inv_pending === 1 ? '' : 's'} have no invoice number yet.`,
        root.kids.has('(NO DMO)') && `${root.kids.get('(NO DMO)')!.agg.trips} trip(s) have no DMO / bill-to set.`].filter(Boolean) as string[],
      cols: [{ k: 'name', label: 'DMO › DLC › Party', indent: true }, { k: 'kind', label: 'Level' }, { k: 'sale', label: 'Sale type' }, { k: 'share', label: 'Share of bags', t: 'pct', sum: true },
        ...MCOLS, { k: 'racks', label: 'Racks', t: 'int' }, { k: 'first', label: 'First dispatch' }, { k: 'last', label: 'Last dispatch' }, { k: 'inv_pending', label: 'Invoice pending', t: 'int', sum: true },
        { k: 'daylist', label: 'Day-wise', t: 'list', unit: 'day', fmt: dayLine }] };
    if (godown) rep.cols = rep.cols.filter(c => c.k !== 'racks');
    rep.kpis = [{ label: 'DMOs', value: root.kids.size, t: 'int' }, { label: 'DLC centres', value: dlcs.size, t: 'int' }, { label: 'Parties / societies', value: parties.size, t: 'int' },
      { label: 'Bags', value: root.agg.bags, t: 'int' }, { label: 'MT', value: root.agg.mt, t: 'mt' }, { label: 'Remaining balance', value: root.agg.balance, t: 'money' }];
    return rep;
  }

  // ───────────────────────── PRODUCT: what went out, per product and per rack ─────────────────────────
  if (kind === 'product') {
    const { w, p } = dispatchWhere(co, sp);
    const NAME = "case when p.name ~* 'GMT' then '(Unrecognised product — date value)' else coalesce(p.name, '(No product)') end";
    if (text) { p.push(`%${text}%`); w.push(`p.name ilike $${p.length}`); }
    const [rows, per] = await Promise.all([
      q(`select ${NAME} as name, ${MONEY}, count(distinct d.rack_id)::int as racks, count(distinct coalesce(d.party_id, d.dlc_id))::int as consignees, count(distinct d.dmo_id)::int as dmos
        ${DISPATCH_JOIN} where ${w.join(' and ')} group by 1 order by sum(d.bags) desc nulls last`, p),
      q(`select ${NAME} as name, case when d.rack_id is null then 'Godown' else to_char(r.rack_date,'DD-MM-YYYY') || case when r.seq>1 then ' #' || r.seq else '' end end as rack, count(*)::int as trips, coalesce(sum(d.bags),0)::int as bags, coalesce(sum(d.qty_mt),0) as mt
        ${DISPATCH_JOIN} where ${w.join(' and ')} group by 1, d.rack_id, r.rack_date, r.seq order by r.rack_date desc nulls last`, p),
    ]);
    const tot = rows.reduce((s: number, r: any) => s + r.bags, 0) || 1;
    for (const r of rows) { r.share = +(r.bags / tot * 100).toFixed(1); r.avg = r.trips ? Math.round(r.bags / r.trips) : null; r.perrack = per.filter((x: any) => x.name === r.name).map((x: any) => ({ day: '', rack: '', ...x })); }
    const rep: Report = { title: 'Product Report', hint: 'Dispatched quantity per product, with the racks it came from. ' + HINT_BAL + ' A product shown as "Unrecognised" was imported with a date instead of a product code — fix it in Master Data → Products and the trips will group correctly.', rows,
      cols: [{ k: 'name', label: 'Product' }, { k: 'share', label: 'Share of bags', t: 'pct', sum: true }, ...MCOLS, { k: 'avg', label: 'Avg bags / trip', t: 'int' }, { k: 'racks', label: 'Racks', t: 'int' }, { k: 'dmos', label: 'DMOs', t: 'int' }, { k: 'consignees', label: 'Parties / DLCs', t: 'int' },
        { k: 'perrack', label: 'By rack', t: 'list', unit: 'rack', fmt: e => `${e.rack} — ${e.trips} trips · ${bagsTxt(e.bags)} bags · ${(+e.mt).toFixed(3)} MT` }] };
    if (godown) rep.cols = rep.cols.filter(c => c.k !== 'racks' && c.k !== 'perrack');
    kpiTotals(rep, [['Bags', 'bags', 'int'], ['MT', 'mt', 'mt'], ['Trips', 'trips', 'int']]); rep.kpis!.unshift({ label: 'Products', value: rows.length, t: 'int' });
    return rep;
  }

  // ───────────────────────── MOTOR MALIK: owner → vehicles ─────────────────────────
  if (kind === 'owner') {
    const { w, p, add } = dispatchWhere(co, sp);
    const key = "coalesce(ow.name,'(NO OWNER)')";
    if (text) { p.push(`%${text}%`); w.push(`(${key} ilike $${p.length} or t.name ilike $${p.length})`); }
    if (sp.owner === 'none') w.push('coalesce(d.owner_id, t.owner_id) is null'); else if (sp.owner) add('coalesce(d.owner_id, t.owner_id)=?', +sp.owner);
    const [rows, veh] = await Promise.all([
      q(`select ${key} as name, ${MONEY}, count(distinct d.truck_id)::int as vehicles, to_char(min(d.dispatch_date),'DD-MM-YYYY') as first, to_char(max(d.dispatch_date),'DD-MM-YYYY') as last
        ${DISPATCH_JOIN} where ${w.join(' and ')} group by 1 order by 1`, p),
      q(`select ${key} as name, t.name as truck, count(*)::int as trips, coalesce(sum(d.bags),0)::int as bags, coalesce(sum(d.qty_mt),0) as mt, sum(${CALC.balance}) as balance
        ${DISPATCH_JOIN} where ${w.join(' and ')} group by 1,2 order by 4 desc`, p),
    ]);
    for (const r of rows) { r.avg = r.trips ? Math.round(r.bags / r.trips) : null; r.vlist = veh.filter((v: any) => v.name === r.name); }
    const rep: Report = { title: 'Motor Malik Report', hint: HINT_BAL + ' Motor malik = owner entered on the trip (else the vehicle owner in Master Data → Trucks). Expand "Vehicles" for the per-vehicle split.', rows,
      cols: [{ k: 'name', label: 'Motor Malik (Owner)' }, { k: 'vehicles', label: 'Vehicles', t: 'int', sum: true }, ...MCOLS, { k: 'avg', label: 'Avg bags / trip', t: 'int' }, { k: 'first', label: 'First trip' }, { k: 'last', label: 'Last trip' },
        { k: 'inv_pending', label: 'Invoice pending', t: 'int', sum: true },
        { k: 'vlist', label: 'Vehicles', t: 'list', unit: 'vehicle', fmt: e => `${e.truck} — ${e.trips} trips · ${bagsTxt(e.bags)} bags · ${(+e.mt).toFixed(3)} MT${e.balance == null ? '' : ` · balance ₹ ${(+e.balance).toLocaleString('en-IN')}`}` }] };
    kpiTotals(rep, [['Owners', '_n', 'int'], ['Vehicles', 'vehicles', 'int'], ['Trips', 'trips', 'int'], ['Freight', 'freight', 'money'], ['Remaining balance', 'balance', 'money']]); rep.kpis![0].value = rows.length;
    return rep;
  }

  // ───────────────────────── WAGON: quantity vs bags loaded, who loaded when ─────────────────────────
  if (kind === 'wagon') {
    const p: any[] = [co]; let w = 'r.company_id=$1';
    if (sp.rack) { p.push(+sp.rack); w += ` and r.id=$${p.length}`; }
    if (sp.from) { p.push(sp.from); w += ` and r.rack_date>=$${p.length}`; }
    if (sp.to) { p.push(sp.to); w += ` and r.rack_date<=$${p.length}`; }
    if (text) { p.push(`%${text}%`); w += ` and w.wagon_no ilike $${p.length}`; }
    const wagons = await q(`with used as (select d.rack_id, dl.wagon_no, sum(dl.bags)::int as used
      from dispatch_labour dl join dispatches d on d.id=dl.dispatch_id where d.company_id=$1 and dl.wagon_no is not null group by 1,2)
      select r.id as rack_id, to_char(r.rack_date,'YYYY-MM-DD') as rack_date, r.seq, w.wagon_no, w.bags, w.product, coalesce(u.used,0) as used, ul.name as unloader
      from rr_wagons w join racks r on r.id=w.rack_id left join used u on u.rack_id=w.rack_id and u.wagon_no=w.wagon_no left join masters ul on ul.id=w.labourer_id
      where ${w} order by r.rack_date desc, r.seq desc, w.sl_no nulls last, w.id`, p);
    const ents = await q(`select d.rack_id, dl.wagon_no, m.name as labourer, dl.bags, d.chit_no, to_char(d.dispatch_date,'DD-MM-YYYY') as dispatch_date
      from dispatch_labour dl join dispatches d on d.id=dl.dispatch_id join masters m on m.id=dl.labourer_id
      where d.company_id=$1 and dl.wagon_no is not null ${sp.rack ? 'and d.rack_id=$2' : ''} order by d.dispatch_date, d.id`, sp.rack ? [co, +sp.rack] : [co]);
    const loaded = new Map<string, any[]>();
    for (const e of ents) { const k = `${e.rack_id}|${e.wagon_no}`; loaded.set(k, [...(loaded.get(k) ?? []), e]); }
    const rows = wagons.map((r: any) => {
      const used = +r.used; const remaining = r.bags == null ? null : +r.bags - used; const es = loaded.get(`${r.rack_id}|${r.wagon_no}`) ?? [];
      return { rack: tag(r.rack_date, r.seq), wagon_no: r.wagon_no, product: r.product ?? '', unloader: r.unloader ?? '', bags: r.bags, used, remaining, pct: r.bags ? +(used / r.bags * 100).toFixed(1) : null,
        status: remaining == null ? '—' : remaining < 0 ? 'Over' : remaining === 0 ? 'Full' : used === 0 ? 'Untouched' : 'Open',
        trucks: es.length, loaded_on: es.length ? (es[0].dispatch_date === es[es.length - 1].dispatch_date ? es[0].dispatch_date : `${es[0].dispatch_date} → ${es[es.length - 1].dispatch_date}`) : '', entries: es };
    });
    const rep: Report = { title: 'Wagon Report', hint: 'Wagon bags = quantity on the RR wagon. Bags used = bags entered against the wagon on data entry. Bags left = wagon bags − bags used. Over = more bags entered than the wagon holds; Untouched = nothing loaded yet. Unloaded by = labourer allotted to the wagon. Expand "Loaded by" for labourer, bags, truck chit no. and date.', rows,
      cols: [{ k: 'rack', label: 'Rack arrival' }, { k: 'wagon_no', label: 'Wagon No.' }, { k: 'product', label: 'Product' }, { k: 'unloader', label: 'Unloaded by' }, { k: 'bags', label: 'Wagon bags', t: 'int', sum: true },
        { k: 'used', label: 'Bags used', t: 'int', sum: true }, { k: 'remaining', label: 'Bags left', t: 'int', sum: true }, { k: 'pct', label: 'Used %', t: 'pct' }, { k: 'status', label: 'Status' }, { k: 'trucks', label: 'Trucks', t: 'int', sum: true }, { k: 'loaded_on', label: 'Loaded on' },
        { k: 'entries', label: 'Loaded by', t: 'list', unit: 'load', fmt: e => `${e.labourer} — ${bagsTxt(e.bags)} bags · Chit ${e.chit_no || '—'} (${e.dispatch_date})` }] };
    const cnt = (s: string) => rows.filter((r: any) => r.status === s).length;
    rep.kpis = [{ label: 'Wagons', value: rows.length, t: 'int' }, { label: 'Full', value: cnt('Full'), t: 'int' }, { label: 'Open', value: cnt('Open'), t: 'int' }, { label: 'Untouched', value: cnt('Untouched'), t: 'int' }, { label: 'Over', value: cnt('Over'), t: 'int' }];
    return rep;
  }

  // ───────────────────────── LABOUR: per rack × labourer (or rolled up), with day-wise loading ─────────────────────────
  const p: any[] = [co]; let w = 'r.company_id=$1';
  if (sp.rack) { p.push(+sp.rack); w += ` and r.id=$${p.length}`; }
  if (sp.from) { p.push(sp.from); w += ` and r.rack_date>=$${p.length}`; }
  if (sp.to) { p.push(sp.to); w += ` and r.rack_date<=$${p.length}`; }
  if (text) { p.push(`%${text}%`); w += ` and lb.name ilike $${p.length}`; }
  const [rows, dayRows] = await Promise.all([
    q(`with ld as (select d.rack_id, l.labourer_id, sum(l.bags)::int loaded from dispatch_labour l join dispatches d on d.id=l.dispatch_id where d.company_id=$1 group by 1,2),
        pay as (select rack_id, labourer_id, coalesce(sum(amount) filter (where kind='payment'),0) paid, coalesce(sum(amount) filter (where kind='khuraki'),0) khuraki from labour_payments group by 1,2),
        keys as (select rack_id, labourer_id from ld union select rack_id, labourer_id from rack_labour union select rack_id, labourer_id from pay)
      select r.id as rack_id, k.labourer_id, to_char(r.rack_date,'YYYY-MM-DD') as rack_date, r.seq, lb.name as labourer, coalesce(lb.rate,0) as cost_per_bag, c.unloading_rate,
        coalesce(ld.loaded,0) as loaded, coalesce(ul.unloading_bags,0) as unloading_bags, coalesce(pay.paid,0) as paid, coalesce(pay.khuraki,0) as khuraki,
        (select count(*) from rr_wagons rw where rw.rack_id=k.rack_id and rw.labourer_id=k.labourer_id)::int as wagons_allot
      from keys k join racks r on r.id=k.rack_id join companies c on c.id=r.company_id join masters lb on lb.id=k.labourer_id
      left join ld on ld.rack_id=k.rack_id and ld.labourer_id=k.labourer_id left join rack_labour ul on ul.rack_id=k.rack_id and ul.labourer_id=k.labourer_id
      left join pay on pay.rack_id=k.rack_id and pay.labourer_id=k.labourer_id
      where ${w} order by r.rack_date desc, r.seq desc, lb.name`, p),
    q(`select d.rack_id, l.labourer_id, to_char(d.dispatch_date,'YYYY-MM-DD') as day, sum(l.bags)::int as bags, count(distinct d.id)::int as trips, array_agg(distinct l.wagon_no) filter (where l.wagon_no is not null) as wagons
      from dispatch_labour l join dispatches d on d.id=l.dispatch_id where d.company_id=$1 group by 1,2,3 order by 3`, [co]),
  ]);
  const dayBy = new Map<string, any[]>();
  for (const d of dayRows) dayBy.set(`${d.rack_id}|${d.labourer_id}`, [...(dayBy.get(`${d.rack_id}|${d.labourer_id}`) ?? []), d]);
  let out: any[] = rows.map((r: any) => { const rack = tag(r.rack_date, r.seq);
    return { ...r, rack, loaded: +r.loaded, unloading_bags: +r.unloading_bags, daylist: (dayBy.get(`${r.rack_id}|${r.labourer_id}`) ?? []).map((d: any) => ({ ...d, rack })) }; });
  if (sp.g === 'labourer') {
    const m = new Map<string, any>();
    for (const r of out) { const a = m.get(r.labourer) ?? { labourer: r.labourer, cost_per_bag: r.cost_per_bag, unloading_rate: r.unloading_rate, loaded: 0, unloading_bags: 0, paid: 0, khuraki: 0, racks: 0, wagons_allot: 0, daylist: [] as any[] };
      a.loaded += r.loaded; a.unloading_bags += r.unloading_bags; a.paid += +r.paid; a.khuraki += +r.khuraki; a.racks++; a.wagons_allot += r.wagons_allot; a.daylist.push(...r.daylist); m.set(r.labourer, a); }
    out = [...m.values()].sort((a, b) => a.labourer.localeCompare(b.labourer));
    for (const r of out) r.daylist.sort((a: any, b: any) => a.day.localeCompare(b.day));
  }
  for (const r of out) {
    r.loading_cost = r.loaded * +r.cost_per_bag; r.unloading_cost = r.unloading_bags * +r.unloading_rate; r.total = r.loading_cost + r.unloading_cost; r.balance = r.total - +r.paid;
    const ds = new Set(r.daylist.map((d: any) => d.day)); r.days_worked = ds.size; r.avg_day = ds.size ? Math.round(r.loaded / ds.size) : null;
  }
  const cols: Col[] = [...(sp.g === 'labourer' ? [{ k: 'labourer', label: 'Labourer' } as Col, { k: 'racks', label: 'Racks', t: 'int' as const, sum: false }]
      : [{ k: 'rack', label: 'Rack', href: (r: any) => `/racks/${r.rack_id}/labour` } as Col, { k: 'labourer', label: 'Labourer' }]),
    { k: 'days_worked', label: 'Days loaded', t: 'int' }, { k: 'loaded', label: 'Bags loaded', t: 'int', sum: true }, { k: 'avg_day', label: 'Avg bags / day', t: 'int' },
    { k: 'cost_per_bag', label: '₹/bag', t: 'money' }, { k: 'loading_cost', label: 'Loading cost', t: 'money', sum: true },
    { k: 'wagons_allot', label: 'Wagons unloaded', t: 'int', sum: true }, { k: 'unloading_bags', label: 'Bags unloaded', t: 'int', sum: true }, { k: 'unloading_cost', label: 'Unloading cost', t: 'money', sum: true },
    { k: 'total', label: 'Total cost', t: 'money', sum: true }, { k: 'paid', label: 'Paid', t: 'money', sum: true }, { k: 'khuraki', label: 'Khuraki', t: 'money', sum: true },
    { k: 'balance', label: 'Balance', t: 'money', sum: true },
    { k: 'daylist', label: 'Day-wise', t: 'list', unit: 'day', fmt: (e: any) => `${dmy(e.day)}${sp.g === 'labourer' ? ` (${e.rack})` : ''} — ${bagsTxt(e.bags)} bags · ${e.trips} trip${e.trips === 1 ? '' : 's'}${e.wagons?.length ? ` · wagon ${e.wagons.join(', ')}` : ''}` }];
  const rep: Report = { title: 'Labour Report', hint: 'Loading cost = bags loaded × labourer ₹/bag (Master Data → Labourers). Unloading cost = bags unloaded × unloading ₹/bag (Master Data → Settings). Balance = total cost − payments. Days loaded = distinct dispatch days the labourer loaded bags; expand "Day-wise" for bags and wagons per day.', rows: out, cols };
  kpiTotals(rep, [['Bags loaded', 'loaded', 'int'], ['Loading cost', 'loading_cost', 'money'], ['Unloading cost', 'unloading_cost', 'money'], ['Total cost', 'total', 'money'], ['Paid', 'paid', 'money'], ['Balance', 'balance', 'money']]);
  return rep;
}

export function totalsOf(rep: Report) {
  const t: Record<string, number> = {}; const rows = rep.totalRows ? rep.rows.filter(rep.totalRows) : rep.rows;
  for (const c of rep.cols) if (c.sum) t[c.k] = rows.reduce((s, r) => s + (+r[c.k] || 0), 0);
  return t;
}
