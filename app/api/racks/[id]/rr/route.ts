import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import { parseRR, saveRR } from '@/lib/rr';
export const runtime = 'nodejs';
type P = { params: Promise<{ id: string }> };
// Upload the rake wagon-wise Excel (.xls/.xlsx). Only SATNA wagons are stored; RR MT / RR No. are filled from the file.
export async function POST(req: Request, { params }: P) {
  const { id: co } = await currentCompany(); const id = +(await params).id;
  const [r] = await q('select id from racks where id=$1 and company_id=$2', [id, co]);
  if (!r) return NextResponse.json({ error: 'Rack not found' }, { status: 404 });
  const form = await req.formData(); const f = form.get('file');
  if (!(f instanceof File)) return NextResponse.json({ error: 'Choose the RR Excel file' }, { status: 400 });
  try {
    const p = parseRR(Buffer.from(await f.arrayBuffer()));
    if (!p.wagons.length) return NextResponse.json({ error: `No SATNA wagons in this file (${p.total} wagons read)` }, { status: 400 });
    const s = await saveRR(id, f.name, p, String(form.get('rr_no') ?? '') || null);
    return NextResponse.json({ ok: true, wagons: p.wagons.length, total: p.total, bags: p.bags, mt: p.mt, rr_no: s.rr, warning: s.warning });
  } catch (e: any) { return NextResponse.json({ error: e.message ?? 'Could not read file' }, { status: 400 }); }
}
