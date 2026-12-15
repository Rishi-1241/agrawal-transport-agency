'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import BuiltyForm from './BuiltyForm';
import type { BuiltyModel } from '@/lib/builty';

// Billty page: the LR form, editable in place; Save stores it (number assigned on first save).
export default function BuiltyEditor({ dispatchId, model, saved }: { dispatchId: number; model: BuiltyModel; saved: boolean }) {
 const router = useRouter(); const [m, setM] = useState(model); const dirty = useRef(new Set<string>()); // fields edited here → copied to the truck chit on save
 const [busy, setBusy] = useState(false);
 const save = async (print: boolean) => {
 setBusy(true);
 // x-quiet: this component shows its own popup (global Toaster stays silent for this call)
 const r = await fetch('/api/builties', { method: 'POST', headers: { 'x-quiet': '1' }, body: JSON.stringify({ dispatch_id: dispatchId, fields: m, changed: [...dirty.current] }) }).catch(() => null);
 setBusy(false);
 if (!r?.ok) return (window as any).appToast?.('Error saving, please try again', true);
 (window as any).appToast?.('Billty saved', false);
 dirty.current.clear();
 router.replace(`/builties/${dispatchId}${print ? '?print=1' : ''}`); router.refresh();
 };
 return <>
 <div className="no-print">
 <h2>{saved ? `Billty ${model.builtyNo}` : 'Generate Billty (LR)'}</h2>
 <div className="row" style={{ marginBottom: 10, alignItems: 'center' }}>
 <button className="btn" disabled={busy} onClick={() => save(false)}>{saved ? 'Update billty' : 'Save billty'}</button>
 <button className="btn ghost" disabled={busy} onClick={() => save(true)}>{saved ? 'Update & Print' : 'Save & Print'}</button>
 {saved && <button className="btn ghost" onClick={() => window.print()}>Print / Save as PDF</button>}
 <span className="mute">{saved ? 'Edit any field, preview, then Update.' : 'Fields are auto-filled — edit if needed, preview, then save. Billty number is assigned on save.'}</span>
 </div></div>
 <BuiltyForm m={m} onChange={p => { Object.keys(p).forEach(k => dirty.current.add(k)); setM(x => ({ ...x, ...p })); }} printable />
 </>;
}
