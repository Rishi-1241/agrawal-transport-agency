import { NextResponse } from 'next/server';
import { q, setRackProducts } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import { num, toISODate } from '@/lib/normalize';
type P = { params: Promise<{ id: string }> };
// Changing the date moves the rack to the next free #seq on the new date.
export async function PATCH(req: Request, { params }: P) {
  const { id: co } = await currentCompany(); const id = +(await params).id; const b = await req.json();
  const date = toISODate(b.rack_date);
  await q(`update racks set name=case when $8 then $2 else name end, rr_qty_mt=case when $9 then $3 else rr_qty_mt end, notes=case when $10 then $4 else notes end, rr_no=case when $11 then $5 else rr_no end,
    seq = case when $6::date is null or $6::date = rack_date then seq else (select coalesce(max(seq),0)+1 from racks x where x.company_id=$7 and x.rack_date=$6::date) end,
    rack_date = coalesce($6::date, rack_date) where id=$1 and company_id=$7`,
    [id, b.name?.trim() || null, num(b.rr_qty_mt), b.notes?.trim() || null, b.rr_no?.trim() || null, date, co, 'name' in b, 'rr_qty_mt' in b, 'notes' in b, 'rr_no' in b]);
  if (Array.isArray(b.products)) await setRackProducts(id, co, b.products);
 return NextResponse.json({ ok: true });
}
export async function DELETE(_: Request, { params }: P) {
  const { id: co } = await currentCompany();
  await q('delete from racks where id=$1 and company_id=$2', [(await params).id, co]);
  return NextResponse.json({ ok: true });
}
