import { q } from './db';
// Merge duplicate master `from` into `to`: re-point every reference, then delete `from`.
export async function mergeMaster(from: number, to: number) {
  for (const c of ['truck_id', 'product_id', 'party_id', 'dmo_id', 'place_id', 'dlc_id']) await q(`update dispatches set ${c}=$2 where ${c}=$1`, [from, to]);
  await q(`insert into dispatch_labour select dispatch_id,$2,bags from dispatch_labour where labourer_id=$1
           on conflict (dispatch_id,labourer_id) do update set bags=dispatch_labour.bags+excluded.bags`, [from, to]);
  await q('delete from dispatch_labour where labourer_id=$1', [from]);
  await q(`insert into rack_labour(rack_id,labourer_id,unloading_bags) select rack_id,$2,unloading_bags from rack_labour where labourer_id=$1
           on conflict (rack_id,labourer_id) do update set unloading_bags=rack_labour.unloading_bags+excluded.unloading_bags`, [from, to]);
  await q('delete from rack_labour where labourer_id=$1', [from]);
  await q('update masters set parent_id=$2 where parent_id=$1', [from, to]);
 await q('update rr_wagons set labourer_id=$2 where labourer_id=$1', [from, to]);
 await q('update labour_payments set labourer_id=$2 where labourer_id=$1', [from, to]);
  await q(`update masters t set use_count=t.use_count+f.use_count, rate=coalesce(t.rate,f.rate), owner_id=coalesce(t.owner_id,f.owner_id), parent_id=coalesce(t.parent_id,f.parent_id), category=coalesce(t.category,f.category), contact_name=coalesce(t.contact_name,f.contact_name), contact_phone=coalesce(t.contact_phone,f.contact_phone), gstin=coalesce(t.gstin,f.gstin), print_name=coalesce(t.print_name,f.print_name), hsn=coalesce(t.hsn,f.hsn), unloading_rate=coalesce(t.unloading_rate,f.unloading_rate) from masters f where f.id=$1 and t.id=$2`, [from, to]);
  await q('delete from masters where id=$1', [from]);
}
