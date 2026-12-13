import { notFound } from 'next/navigation';
import { q, rackProducts } from '@/lib/db';
import { currentCompany, companyRacks, rackLabel, DISPATCH_SELECT, DISPATCH_JOIN } from '@/lib/queries';
import DispatchForm from '@/components/DispatchForm';

export default async function EditEntry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { id: co, code, cfg } = await currentCompany();
  const [d] = await q(`select ${DISPATCH_SELECT} ${DISPATCH_JOIN} where d.id=$1 and d.company_id=$2`, [id, co]);
  if (!d) notFound();
  const godown = d.section === 'GODOWN'; // same form for rack and godown (godown: no rack / truck chit / wagons)
 const [b] = await q<{ advance: string | null; do_no: string | null }>('select advance, do_no from builties where dispatch_id=$1', [id]);
  const lab = await q<{ name: string; bags: number; wagon_no: string | null }>('select m.name, l.bags, l.wagon_no from dispatch_labour l join masters m on m.id=l.labourer_id where l.dispatch_id=$1', [id]);
  const values: Record<string, any> = {};
  for (const f of cfg.fields) values[f.key] = (f.extra ? d.extra?.[f.key] : d[f.key]) ?? '';
  values.lr_no = d.lr_no; values.invoice_no = d.invoice_no ?? '';
  const all = await companyRacks(co); const prods = await rackProducts(all.map(r => r.id));
 const racks = all.map(r => ({ id: r.id, label: rackLabel(r), products: prods[r.id] ?? [], rr_no: r.rr_no ?? '' }));
  return <><h2>Add Billty Entry</h2>
    <DispatchForm code={code} racks={godown ? [] : racks} section={godown ? 'GODOWN' : 'RACK'} initial={{ id: d.id, rack_id: d.rack_id, has_builty: !!b, advance: b?.advance != null ? String(+b.advance) : d.advance != null ? String(+d.advance) : '', do_no: b?.do_no ?? '', values, labour: Object.fromEntries(lab.map(l => [l.name, { bags: String(l.bags), wagon: l.wagon_no ?? '' }])) }} /></>;
}
