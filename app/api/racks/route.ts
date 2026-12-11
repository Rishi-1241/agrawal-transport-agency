import { NextResponse } from 'next/server';
import { q, setRackProducts } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import { toISODate, num } from '@/lib/normalize';
// New rack: arrival date (editable later) + RR No. The RR Excel is uploaded right after via /api/racks/[id]/rr.
export async function POST(req: Request) {
  const { id: co } = await currentCompany(); const b = await req.json();
  const date = toISODate(b.rack_date); if (!date) return NextResponse.json({ error: 'Rack date required' }, { status: 400 });
  const [r] = await q<{ id: number }>(
    `insert into racks(company_id,rack_date,seq,name,rr_qty_mt,notes,rr_no)
     values ($1,$2,(select coalesce(max(seq),0)+1 from racks where company_id=$1 and rack_date=$2),$3,$4,$5,$6) returning id`,
 [co, date, b.name?.trim() || null, num(b.rr_qty_mt), b.notes?.trim() || null, b.rr_no?.trim() || null]);
 await setRackProducts(r.id, co, b.products);
  return NextResponse.json({ id: r.id });
}
