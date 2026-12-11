import { notFound } from 'next/navigation';
import Link from 'next/link';
import { q, ensureLabourers, LABOUR_ORDER } from '@/lib/db';
import { currentCompany, rackLabel } from '@/lib/queries';
import LabourEditor from '@/components/LabourEditor';

export default async function LabourPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { id: co, cfg } = await currentCompany();
  const [r] = await q(`select *, to_char(rack_date,'YYYY-MM-DD') as rack_date from racks where id=$1 and company_id=$2`, [id, co]);
  if (!r) notFound();
  await ensureLabourers(co);
  const [names, rl, loaded, pay, [co2]] = await Promise.all([
    q<{ id: number; name: string; rate: any }>(`select id,name,rate from masters where company_id=$1 and kind='labourer' order by ${LABOUR_ORDER}, use_count desc, name`, [co]),
    q(`select labourer_id, unloading_bags from rack_labour where rack_id=$1`, [id]),
    q(`select l.labourer_id, sum(l.bags)::int bags from dispatch_labour l join dispatches d on d.id=l.dispatch_id where d.rack_id=$1 group by 1`, [id]),
    q(`select id, labourer_id, to_char(pay_date,'YYYY-MM-DD') pay_date, amount, kind, note from labour_payments where rack_id=$1 order by pay_date, id`, [id]),
    q('select unloading_rate from companies where id=$1', [co]),
  ]);
  const rows = names.map(n => ({ name: n.name, cost: +(n.rate ?? 0), unloading_bags: rl.find((z: any) => z.labourer_id === n.id)?.unloading_bags ?? 0, loaded: loaded.find((z: any) => z.labourer_id === n.id)?.bags ?? 0 }));
  const payments = pay.map((p: any) => ({ ...p, name: names.find(n => n.id === p.labourer_id)?.name ?? '' }));
  return <>
    <div><Link href={`/racks/${id}`}>← Back to rack {rackLabel(r)}</Link> · <Link href={`/racks/wagons?rack=${id}`}>Wagon allotment (sets unloading bags) →</Link></div>
    <h2>Labour &amp; Payments — {rackLabel(r)}</h2>
    <LabourEditor rackId={r.id} kg={cfg.kgPerBag} rrMt={r.rr_qty_mt ? +r.rr_qty_mt : null} unloadRate={+co2.unloading_rate} rows={rows} payments={payments} />
  </>;
}
