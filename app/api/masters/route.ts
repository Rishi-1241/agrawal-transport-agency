import { NextResponse } from 'next/server';
import { q, ensureLabourers, LABOUR_ORDER } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import { cleanKind, normKey, num } from '@/lib/normalize';
import { dmoLabel, MARKFED_PREFIX } from '@/lib/builty';
// GET: all suggestion lists for the selected company (filtered client-side → zero typing latency).
export async function GET() {
  const { id } = await currentCompany(); await ensureLabourers(id); // labourers must exist before they are read below
  // all seven lookups are independent → run together (one network wait instead of seven)
  const [rows, catRows, allParties, dmoRows, drivers, owners] = await Promise.all([
    q<{ kind: string; name: string }>(`select kind,name from masters where company_id=$1 order by case when kind='labourer' then ${LABOUR_ORDER} else 0 end, case when kind='dmo' and gstin is not null then 0 else 1 end, use_count desc, name`, [id]),
    q<{ name: string; category: string | null }>(`select name, category from masters where company_id=$1 and kind='party' and category is not null order by use_count desc, name`, [id]),
    // 'ALL' = every party in the DB, including ones with no category yet (so unmapped names are not missed)
    q<{ name: string }>(`select name from masters where company_id=$1 and kind='party' order by use_count desc, name`, [id]),
    // DMO as printed on the bill / builty (e.g. MP STATE CO-OP MARKETING FEDERATION (MARKFED) - PANNA); falls back to its short name
    q<{ name: string; print_name: string | null }>(`select name, print_name from masters where company_id=$1 and kind='dmo' order by case when gstin is not null then 0 else 1 end, use_count desc, name`, [id]),
    // drivers seen on past entries and trucks (most used first) → Driver Name suggestions
    q<{ name: string }>(`select name from (select upper(trim(driver_name)) as name, count(*) n from dispatches where company_id=$1 and coalesce(trim(driver_name),'')<>'' group by 1
 union all select upper(trim(driver_name)), 0 from masters where company_id=$1 and kind='truck' and coalesce(trim(driver_name),'')<>'') x group by name order by sum(n) desc, name`, [id]),
    q<{ name: string }>('select name from owners order by name'), // Motor Malik suggestions
  ]);
  const out: Record<string, string[]> = {};
  for (const r of rows) (out[r.kind] ??= []).push(r.name);
  for (const r of catRows) (out['party_' + r.category] ??= []).push(r.name); // lists per sale type
  out.party_ALL = allParties.map(r => r.name);
  out.dmo_print = dmoRows.map(r => dmoLabel(r.name, r.print_name));
  out.driver = drivers.map(r => r.name);
  out.owner = owners.map(o => o.name);
  return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store' } });
}
// POST: add a master entry manually (Master Data page).
export async function POST(req: Request) {
  const { id } = await currentCompany(); const b = await req.json();
  const name = cleanKind(b.kind, b.name);
  if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  const t = (k: string) => String(b[k] ?? '').trim().toUpperCase() || null;
  const r = await q(`insert into masters(company_id,kind,name,norm,rate,owner_id,gstin,contact_name,contact_phone,parent_id,category,unloading_rate,print_name,hsn)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) on conflict (company_id,kind,norm) do nothing returning id`,
    [id, b.kind, name, normKey(name), num(b.rate), b.owner_id ? +b.owner_id : null, t('gstin'), t('contact_name'), String(b.contact_phone ?? '').trim() || null,
     b.parent_id ? +b.parent_id : null, t('category'), num(b.unloading_rate), t('print_name'), t('hsn'), t('driver_name'), String(b.driver_mobile ?? '').trim() || null]);
  if (!r.length) return NextResponse.json({ error: 'Already exists' }, { status: 409 });
  return NextResponse.json({ id: r[0].id });
}
