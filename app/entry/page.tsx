import Link from 'next/link';
import { currentCompany, companyRacks, rackLabel, type SP } from '@/lib/queries';
import { rackProducts } from '@/lib/db';
import DispatchForm from '@/components/DispatchForm';
export default async function Entry({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams; const { id, code } = await currentCompany();
  const all = await companyRacks(id); const prods = await rackProducts(all.map(r => r.id));
 let racks = all.map(r => ({ id: r.id, label: rackLabel(r), products: prods[r.id] ?? [], rr_no: r.rr_no ?? '' }));
  if (sp.rack) racks = [...racks.filter(r => r.id === +sp.rack!), ...racks.filter(r => r.id !== +sp.rack!)];
  return <><h2>Data Entry</h2>
    {!racks.length ? <div className="card">No rack yet. Create one from <Link href="/racks">Rack Management → + New rack</Link>, then come back.</div> : <DispatchForm key={code} code={code} racks={racks} />}</>;
}
