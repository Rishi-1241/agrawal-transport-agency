import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import { normKey } from '@/lib/normalize';
import { dmoLabel } from '@/lib/builty';
// party → distinct (DMO, place) combos by use; place → last distance/rate; dmo → freight rate from Master Data.
export async function GET(req: Request) {
  const { id } = await currentCompany();
  const u = new URL(req.url); const party = u.searchParams.get('party'), place = u.searchParams.get('place'), dmo = u.searchParams.get('dmo'), dlc = u.searchParams.get('dlc'), truck = u.searchParams.get('truck'), driver = u.searchParams.get('driver');
  if (party) {
    const rows = await q(`select dm.name as dmo, pl.name as place, count(*)::int as n, max(d.id) as last_id,
        (array_agg(d.distance order by d.id desc))[1] as distance, (array_agg(d.rate order by d.id desc))[1] as rate, dm.rate as contract_rate
      from dispatches d join masters pa on pa.id=d.party_id and pa.company_id=$1 and pa.kind='party' and pa.norm=$2
      left join masters dm on dm.id=d.dmo_id left join masters pl on pl.id=d.place_id
      group by dm.name, dm.rate, pl.name order by n desc, last_id desc limit 12`, [id, normKey(party)]);
    // master links: bill-to (parent), sale type, GSTIN, unloading ₹/bag, contact
    const [meta] = await q(`select pa.category, pa.gstin, pa.unloading_rate, pa.contact_name, pa.contact_phone, pa.rate as party_rate, d.name as dmo, d.print_name as dmo_print, d.gstin as dmo_gstin, d.rate as contract_rate
      from masters pa left join masters d on d.id=pa.parent_id where pa.company_id=$1 and pa.kind='party' and pa.norm=$2`, [id, normKey(party)]);
    if (meta) meta.dmo_print = dmoLabel(meta.dmo, meta.dmo_print);
 return NextResponse.json({ combos: rows, meta: meta ?? null });
  }
  if (driver) { // latest mobile number used with this driver
 const [r] = await q(`select driver_mobile from (select driver_mobile, id from dispatches where company_id=$1 and upper(trim(driver_name))=upper(trim($2)) and coalesce(trim(driver_mobile),'')<>''
 union all select driver_mobile, 0 from masters where company_id=$1 and kind='truck' and upper(trim(driver_name))=upper(trim($2)) and coalesce(trim(driver_mobile),'')<>'') x order by id desc limit 1`, [id, driver]);
 return NextResponse.json({ mobile: r?.driver_mobile ?? null });
 }
 if (truck) {
 const [t] = await q(`select t.driver_name, t.driver_mobile, o.name as owner from masters t left join owners o on o.id=t.owner_id where t.company_id=$1 and t.kind='truck' and t.norm=$2`, [id, normKey(truck)]);
 return NextResponse.json({ truck: t ?? null });
 }
 if (dlc) {
    const [meta] = await q(`select dl.gstin, dl.unloading_rate, dl.contact_name, dl.contact_phone, d.name as dmo, d.print_name as dmo_print, d.gstin as dmo_gstin
      from masters dl left join masters d on d.id=dl.parent_id where dl.company_id=$1 and dl.kind='dlc' and dl.norm=$2`, [id, normKey(dlc)]);
    if (meta) meta.dmo_print = dmoLabel(meta.dmo, meta.dmo_print);
 return NextResponse.json({ meta: meta ?? null });
  }
  if (place) {
    const rows = await q(`select d.distance, d.rate from dispatches d join masters pl on pl.id=d.place_id and pl.company_id=$1 and pl.kind='place' and pl.norm=$2 order by d.id desc limit 1`, [id, normKey(place)]);
    return NextResponse.json({ latest: rows[0] ?? null });
  }
  if (dmo) {
    const rows = await q(`select rate, gstin from masters where company_id=$1 and kind='dmo' and norm=$2`, [id, normKey(dmo)]);
    return NextResponse.json({ rate: rows[0]?.rate ?? null, gstin: rows[0]?.gstin ?? null });
  }
  return NextResponse.json({});
}
