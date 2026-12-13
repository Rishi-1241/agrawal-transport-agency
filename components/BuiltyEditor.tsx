'use client';
import { useRouter } from 'next/navigation';
import BuiltyDetails from './BuiltyDetails';
import BuiltySheet from './BuiltySheet';
import type { BuiltyModel } from '@/lib/builty';

// Billty page: read-only view + Print. Editing (and labour) lives in the single entry form at /entry/[id].
export default function BuiltyEditor({ dispatchId, model }: { dispatchId: number; model: BuiltyModel; saved?: boolean }) {
 const router = useRouter();
 return <>
 <div className="no-print">
 <h2>Billty {model.builtyNo}</h2>
 <div className="row" style={{ marginBottom: 10, alignItems: 'center' }}>
 <button className="btn ghost" onClick={() => router.push(`/entry/${dispatchId}`)}>Edit</button>
 <button className="btn" onClick={() => window.print()}>Print</button>
 <span className="mute">Choose “Save as PDF” in the print dialog to get a PDF.</span>
 </div></div>
 <div className="no-print"><BuiltyDetails m={model} /></div><div className="print-only"><BuiltySheet m={model} /></div>
 </>;
}
