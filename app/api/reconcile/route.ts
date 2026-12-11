import { NextResponse } from 'next/server';
import { currentCompany } from '@/lib/queries';
import { parseSapFile, storeAndMatch } from '@/lib/sap';
export const runtime = 'nodejs';
// Upload one or more SAP dispatch reports. Safe to repeat: deliveries are unique by SAP delivery number and matches never change once made.
export async function POST(req: Request) {
  const { id } = await currentCompany();
  const files = (await req.formData()).getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return NextResponse.json({ error: 'Choose at least one SAP report (.xlsx / .xls)' }, { status: 400 });
  const parsed: { name: string; rows: any[] }[] = [];
  try { for (const f of files) parsed.push({ name: f.name, rows: (await parseSapFile(await f.arrayBuffer())).rows }); }
  catch (e: any) { return NextResponse.json({ error: e.message ?? 'Could not read file' }, { status: 400 }); }
  return NextResponse.json(await storeAndMatch(id, parsed));
}
