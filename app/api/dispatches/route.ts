import { NextResponse } from 'next/server';
import { saveDispatch } from '../../../lib/dispatch';
import { currentCompany } from '../../../lib/queries';
export async function POST(req: Request) {
  const { id: co, code } = await currentCompany();
  const body = await req.json();
  if (!body.rack_id || !body.dispatch_date) return NextResponse.json({ error: 'Rack and date are required' }, { status: 400 });
  try { return NextResponse.json({ id: await saveDispatch(co, code, body) }); }
  catch (e: any) { console.error('POST /api/dispatches', e); return NextResponse.json({ error: e?.message ?? 'Save failed' }, { status: 500 }); }
}
