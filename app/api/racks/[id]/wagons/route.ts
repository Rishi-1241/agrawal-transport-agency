import { NextResponse } from 'next/server';
import { q, masterId } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
import { allot, syncUnloading } from '@/lib/rr';
type P = { params: Promise<{ id: string }> };
// GET → wagons of the rack (RR sheet order) with their allotted labourer, for the wagon dropdown on data entry.
export async function GET(req: Request, { params }: P) {
 const { id: co } = await currentCompany(); const rackId = +(await params).id;
 const exclude = new URL(req.url).searchParams.get('exclude'); // the entry being edited: its own bags do not count as used
 // each wagon with the labourer it is allotted to (Rack Management → Wagon allotment); null = not allotted yet.
 // bags = the wagon's quantity (RR file); used = bags already entered against it on other entries
 const rows = await q<{ wagon_no: string; labourer: string | null; bags: number | null; is_allotted: boolean; used: number }>(`select w.wagon_no, m.name as labourer, w.bags, r.is_allotted,
 coalesce((select sum(dl.bags) from dispatch_labour dl join dispatches d on d.id=dl.dispatch_id where d.rack_id=w.rack_id and dl.wagon_no=w.wagon_no and ($3::bigint is null or d.id<>$3::bigint)),0)::int as used
 from rr_wagons w join racks r on r.id=w.rack_id
 left join masters m on m.id=w.labourer_id where w.rack_id=$1 and r.company_id=$2 order by w.sl_no nulls last, w.id`, [rackId, co, exclude ? +exclude : null]);
 return NextResponse.json(rows);
}
// PUT { auto: [labourer names] } → equal consecutive split; or { rows: [{ id, labourer }] } → manual. Then unloading bags are re-synced.
export async function PUT(req: Request, { params }: P) {
  const { id: co } = await currentCompany(); const rackId = +(await params).id; const b = await req.json();
  const [r] = await q('select id from racks where id=$1 and company_id=$2', [rackId, co]);
  if (!r) return NextResponse.json({ error: 'Rack not found' }, { status: 404 });
  const ids = new Map<string, number | null>();
  const lid = async (n: string) => { if (!ids.has(n)) ids.set(n, await masterId(co, 'labourer', n)); return ids.get(n) ?? null; };
  let pairs: { id: number; l: number | null }[];
  if (Array.isArray(b.auto)) {
    const labs: number[] = [];
    for (const n of b.auto) { const l = await lid(n); if (l != null && !labs.includes(l)) labs.push(l); }
    const ws = await q<{ id: number }>('select id from rr_wagons where rack_id=$1 order by sl_no nulls last, id', [rackId]);
    const a = allot(ws, labs); pairs = ws.map((w, i) => ({ id: w.id, l: a[i] }));
  } else {
    pairs = [];
    for (const x of b.rows ?? []) {
      const wid = x.id ?? (await q<{ id: number }>('select id from rr_wagons where rack_id=$1 and wagon_no=$2', [rackId, x.wagon_no]))[0]?.id; // new-rack flow sends wagon_no
      if (wid != null) pairs.push({ id: +wid, l: x.labourer ? await lid(x.labourer) : null });
    }
  }
  await q('update rr_wagons w set labourer_id=x.l from jsonb_to_recordset($2::jsonb) as x(id bigint, l int) where w.id=x.id and w.rack_id=$1', [rackId, JSON.stringify(pairs)]);
  await syncUnloading(rackId);
  return NextResponse.json({ ok: true });
}
