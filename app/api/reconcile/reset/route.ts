import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { currentCompany } from '@/lib/queries';
// Start over for the selected company: forget all uploaded SAP deliveries and blank every invoice number.
export async function POST() {
  const { id } = await currentCompany();
  await q('delete from sap_deliveries where company_id=$1', [id]);
  const r = await q('update dispatches set invoice_no=null where company_id=$1 and invoice_no is not null returning id', [id]);
  return NextResponse.json({ cleared: r.length });
}
