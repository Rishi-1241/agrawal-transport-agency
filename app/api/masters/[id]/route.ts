import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { cleanKind, normKey, num } from '@/lib/normalize';
import { mergeMaster } from '@/lib/merge';
type P = { params: Promise<{ id: string }> };
// PATCH {name?, rate?, owner_id?, merge?}. Renaming onto an existing name asks for a merge (re-points all records).
export async function PATCH(req: Request, { params }: P) {
  const id = +(await params).id; const b = await req.json();
  const [m] = await q<{ kind: string; company_id: number }>('select kind, company_id from masters where id=$1', [id]);
  if (!m) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if ('rate' in b) await q('update masters set rate=$2 where id=$1', [id, num(b.rate)]);
  // detail fields (party / DMO / product / DLC): GSTIN, contacts, bill-to parent, category, unloading ₹/bag, print name, HSN
  for (const k of ['gstin', 'contact_name', 'contact_phone', 'category', 'print_name', 'hsn', 'driver_name', 'driver_mobile']) if (k in b) await q(`update masters set ${k}=$2 where id=$1`, [id, String(b[k] ?? '').trim() ? (k === 'contact_phone' || k === 'driver_mobile' ? String(b[k]).trim() : String(b[k]).trim().toUpperCase()) : null]);
  if ('unloading_rate' in b) await q('update masters set unloading_rate=$2 where id=$1', [id, num(b.unloading_rate)]);
  if ('parent_id' in b) await q('update masters set parent_id=$2 where id=$1 and $2 is distinct from $1', [id, b.parent_id ? +b.parent_id : null]);
  if ('owner_id' in b) await q('update masters set owner_id=$2 where id=$1', [id, b.owner_id ? +b.owner_id : null]);
  if (b.name != null) {
    const nm = cleanKind(m.kind, b.name); if (!nm) return NextResponse.json({ error: 'Empty name' }, { status: 400 });
    const [dup] = await q<{ id: number }>('select id from masters where company_id=$1 and kind=$2 and norm=$3 and id<>$4', [m.company_id, m.kind, normKey(nm), id]);
    if (dup && !b.merge) return NextResponse.json({ error: `"${nm}" already exists. Merge into it?`, canMerge: true }, { status: 409 });
    if (dup) await mergeMaster(id, dup.id); else await q('update masters set name=$2,norm=$3 where id=$1', [id, nm, normKey(nm)]);
  }
  return NextResponse.json({ ok: true });
}
export async function DELETE(_: Request, { params }: P) {
  try { await q('delete from masters where id=$1', [(await params).id]); }
  catch { return NextResponse.json({ error: 'In use by records. Rename or merge it instead.' }, { status: 409 }); }
  return NextResponse.json({ ok: true });
}
