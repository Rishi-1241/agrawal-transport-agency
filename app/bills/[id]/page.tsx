import { notFound } from 'next/navigation';
import Link from 'next/link';
import { q } from '@/lib/db';
import { currentCompany, DISPATCH_SELECT, DISPATCH_JOIN, type SP } from '@/lib/queries';
import { CONTRACTOR } from '@/lib/config';
import { buildBill } from '@/lib/bill';
import BillSheet from '@/components/BillSheet';
import PrintButton from '@/components/PrintButton';
import AutoPrint from '@/components/AutoPrint';

// Bill number is assigned once and never changes; the bills row keeps what was printed (bill-to, GSTINs, ship-to).
export default async function Bill({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params; const sp = await searchParams; const { id: co, code, cfg } = await currentCompany();
  const [d] = await q(`select ${DISPATCH_SELECT} ${DISPATCH_JOIN} where d.id=$1 and d.company_id=$2`, [id, co]);
  if (!d) notFound();
  const pre = buildBill(cfg, d, '');
  const [b] = await q<{ id: number }>(
    `insert into bills(dispatch_id,company_id,bill_to,bill_gstin,ship_to,ship_gstin,contractor_gstin,company_gstin,printed_at) values ($1,$2,$3,$4,$5,$6,$7,$8,now())
     on conflict (dispatch_id) do update set bill_to=excluded.bill_to, bill_gstin=excluded.bill_gstin, ship_to=excluded.ship_to, ship_gstin=excluded.ship_gstin,
       contractor_gstin=excluded.contractor_gstin, company_gstin=excluded.company_gstin, printed_at=now() returning id`,
    [id, co, pre.billTo, pre.billGstin || null, pre.shipTo || null, pre.shipGstin || null, CONTRACTOR.gstin, cfg.billHeader.gstin || null]);
  const m = { ...pre, billNo: `${code}-${String(b.id).padStart(5, '0')}` };
  return <>
    <div className="no-print"><Link href="/bills">← Back to Bill Generation</Link> · <Link href={`/entry/${id}`}>Edit truck chit</Link></div>
    <PrintButton />
    <AutoPrint on={sp.print === '1'} />
    <BillSheet m={m} />
  </>;
}
