import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import { num } from '@/lib/normalize';
export async function PATCH(req: Request) {
  const { id } = await currentCompany(); const v = num((await req.json()).unloading_rate);
  if (v == null || v < 0) return NextResponse.json({ error: 'Enter a valid rate' }, { status: 400 });
  await q('update companies set unloading_rate=$2 where id=$1', [id, v]);
  return NextResponse.json({ ok: true });
}
