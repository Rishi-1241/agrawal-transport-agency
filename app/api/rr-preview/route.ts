import { NextResponse } from 'next/server';
import { parseRR } from '@/lib/rr';
export const runtime = 'nodejs';
// Read-only: parses the RR Excel and returns the SATNA wagons for preview. Nothing is saved.
export async function POST(req: Request) {
  const f = (await req.formData()).get('file');
  if (!(f instanceof File)) return NextResponse.json({ error: 'Choose the RR Excel file' }, { status: 400 });
  try { return NextResponse.json(parseRR(Buffer.from(await f.arrayBuffer()))); }
  catch (e: any) { return NextResponse.json({ error: e.message ?? 'Could not read file' }, { status: 400 }); }
}
