import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { cleanName } from '@/lib/normalize';
export async function POST(req: Request) {
  const name = cleanName((await req.json()).name); if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  const r = await q('insert into owners(name) values ($1) on conflict do nothing returning id', [name]);
  return r.length ? NextResponse.json({ id: r[0].id }) : NextResponse.json({ error: 'Already exists' }, { status: 409 });
}
export async function PATCH(req: Request) {
  const { id, name } = await req.json(); const n = cleanName(name);
  try { await q('update owners set name=$2 where id=$1', [id, n]); } catch { return NextResponse.json({ error: 'Already exists' }, { status: 409 }); }
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: Request) {
  await q('delete from owners where id=$1', [new URL(req.url).searchParams.get('id')]);   // trucks keep working; owner becomes blank
  return NextResponse.json({ ok: true });
}
