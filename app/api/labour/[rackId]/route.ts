import { NextResponse } from 'next/server';
import { q, masterId } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import { num, toISODate } from '@/lib/normalize';
type P = { params: Promise<{ rackId: string }> };
// PUT: save unloading bags per labourer (rates come from Master Data).  POST: add payment.  DELETE ?pid=: remove payment.
export async function PUT(req: Request, { params }: P) {
  const { id: co } = await currentCompany(); const rackId = +(await params).rackId; const { rows } = await req.json();
  for (const r of rows) {
    const lid = await masterId(co, 'labourer', r.name); if (!lid) continue;
    await q(`insert into rack_labour(rack_id,labourer_id,unloading_bags) values ($1,$2,$3)
      on conflict (rack_id,labourer_id) do update set unloading_bags=$3`, [rackId, lid, Math.round(num(r.unloading_bags) ?? 0)]);
  }
  return NextResponse.json({ ok: true });
}
export async function POST(req: Request, { params }: P) {
  const { id: co } = await currentCompany(); const rackId = +(await params).rackId; const b = await req.json();
  const lid = await masterId(co, 'labourer', b.name); const amt = num(b.amount);
  if (!lid || amt == null) return NextResponse.json({ error: 'Labourer and amount required' }, { status: 400 });
  await q('insert into labour_payments(rack_id,labourer_id,pay_date,amount,kind,note) values ($1,$2,$3,$4,$5,$6)',
    [rackId, lid, toISODate(b.pay_date) ?? new Date().toISOString().slice(0, 10), amt, b.kind === 'khuraki' ? 'khuraki' : 'payment', b.note?.trim() || null]);
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: Request, { params }: P) {
  await q('delete from labour_payments where id=$1 and rack_id=$2', [new URL(req.url).searchParams.get('pid'), (await params).rackId]);
  return NextResponse.json({ ok: true });
}
