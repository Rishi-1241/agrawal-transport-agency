'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
export default function SapUpload({ company }: { company: string }) {
  const r = useRouter(); const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false); const [res, setRes] = useState<any>(null); const [err, setErr] = useState('');
  async function go() {
    const files = ref.current?.files; if (!files?.length) return setErr('Choose one or more SAP reports first');
    setBusy(true); setErr(''); setRes(null);
    const fd = new FormData(); for (const f of Array.from(files)) fd.append('files', f);
    const x = await fetch('/api/reconcile', { method: 'POST', body: fd }); const j = await x.json(); setBusy(false);
    if (!x.ok) return setErr(j.error); setRes(j); if (ref.current) ref.current.value = ''; r.refresh();
  }
  async function clearAll() {
    if (!confirm(`Clear ALL invoice numbers and uploaded SAP data for ${company}? You can upload the reports again afterwards.`)) return;
    setBusy(true); const j = await (await fetch('/api/reconcile/reset', { method: 'POST' })).json(); setBusy(false);
    setRes(null); setErr(''); alert(`Cleared ${j.cleared} invoice numbers.`); r.refresh();
  }
  return <div className="card">
    <div className="row"><div style={{ flex: 1, minWidth: 280 }}><label>SAP dispatch reports (.xlsx or .xls) — you can select several at once</label><input ref={ref} type="file" accept=".xlsx,.xls,.csv" multiple /></div>
      <button className="btn" disabled={busy} onClick={go}>{busy ? 'Working…' : `Upload & match to ${company}`}</button>
      <button className="btn red" disabled={busy} onClick={clearAll}>Clear invoices</button></div>
    {err && <p className="bad">{err}</p>}
    {res && <p className="ok" style={{ marginBottom: 0 }}>
      {res.per.map((f: any) => <span key={f.name} style={{ display: 'block' }}>{f.name.slice(-40)}: {f.rows} rows · {f.added} new · {f.known} already uploaded</span>)}
      <b>{res.matched} new invoice{res.matched === 1 ? '' : 's'} tagged.</b></p>}
  </div>;
}
