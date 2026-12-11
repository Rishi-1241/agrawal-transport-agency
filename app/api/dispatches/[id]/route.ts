import { NextResponse } from 'next/server';
import { saveDispatch } from '../../../../lib/dispatch';
import { currentCompany } from '../../../../lib/queries';
import { q } from '../../../../lib/db';
type P = { params: Promise<{ id: string }> };
export async function PUT(req: Request, { params }: P) {
  const { id: co, code } = await currentCompany();
  try { return NextResponse.json({ id: await saveDispatch(co, code, await req.json(), +(await params).id) }); }
  catch (e: any) { console.error('PUT /api/dispatches/[id]', e); return NextResponse.json({ error: e?.message ?? 'Update failed' }, { status: 500 }); }
}
export async function DELETE(_: Request, { params }: P) {
  await q('delete from dispatches where id=$1', [(await params).id]);
  return NextResponse.json({ ok: true });
}
