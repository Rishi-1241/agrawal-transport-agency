'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { SALE_TYPES, SALE_LABEL } from '@/lib/config';
type Opt = { id: number | string; label: string };
type Props = {
  sp: Record<string, string | undefined>; action: string;
  racks?: Opt[]; owners?: Opt[]; dlcs?: Opt[]; sale?: boolean; invoice?: boolean; dateLabel?: string; qLabel?: string; keep?: string[]; noDates?: boolean;   // keep: query params preserved as-is (e.g. report tab)
};
// Filters apply automatically: text is debounced (200 ms), dropdowns/dates apply immediately.
export default function LiveFilters({ sp, action, racks, owners, dlcs, sale, invoice, dateLabel = '', qLabel = 'Search party, truck, DMO, place, chit, LR, invoice', keep = [], noDates }: Props) {
  const r = useRouter(); const [, start] = useTransition();
  const [v, setV] = useState({ rack: sp.rack ?? '', from: sp.from ?? '', to: sp.to ?? '', q: sp.q ?? '', owner: sp.owner ?? '', inv: sp.inv ?? '', sale: sp.sale ?? '', dlc: sp.dlc ?? '' });
  const last = useRef(JSON.stringify(v));
  useEffect(() => {
    const cur = JSON.stringify(v); if (cur === last.current) return;
    const textChanged = JSON.parse(last.current).q !== v.q;
    const t = setTimeout(() => {
      last.current = cur;
      const p = new URLSearchParams(Object.entries(v).filter(([, x]) => x) as [string, string][]);
      for (const k of keep) if (sp[k]) p.set(k, sp[k]!);
      start(() => r.replace(`${action}${p.size ? '?' + p : ''}`));
    }, textChanged ? 200 : 0);
    return () => clearTimeout(t);
  }, [v]); // eslint-disable-line
  const set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  const sel = (k: 'rack' | 'owner' | 'dlc', label: string, all: string, o: Opt[]) => (
    <div style={{ minWidth: 200 }}><label>{label}</label><select value={v[k]} onChange={e => set(k, e.target.value)}><option value="">{all}</option>
      {o.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></div>);
  return (
    <div className="card row">
      {racks && sel('rack', 'Rack', 'All racks', racks)}
      {!noDates && <div><label>{dateLabel ? dateLabel + ' from' : 'From'}</label><input type="date" value={v.from} onChange={e => set('from', e.target.value)} /></div>}
      {!noDates && <div><label>{dateLabel ? dateLabel + ' to' : 'To'}</label><input type="date" value={v.to} onChange={e => set('to', e.target.value)} /></div>}
      {owners && sel('owner', 'Owner', 'All owners', [...owners, { id: 'none', label: '(No owner)' }])}
      {sale && <div><label>Sale type</label><select value={v.sale} onChange={e => set('sale', e.target.value)}><option value="">All</option>{SALE_TYPES.map(t => <option key={t} value={t}>{SALE_LABEL[t] ?? t}</option>)}</select></div>}
 {dlcs && sel('dlc', 'DLC', 'All DLCs', dlcs)}
 {invoice && <div><label>Invoice</label><select value={v.inv} onChange={e => set('inv', e.target.value)}><option value="">All</option><option value="pending">Pending (blank)</option><option value="done">Invoiced</option></select></div>}
      <div style={{ flex: 1, minWidth: 200 }}><label>{qLabel}</label><input autoFocus={!!sp.q} placeholder="Type to filter…" value={v.q} onChange={e => set('q', e.target.value)} /></div>
      <button type="button" className="btn ghost" onClick={() => setV({ rack: '', from: '', to: '', q: '', owner: '', inv: '', sale: '', dlc: '' })}>Reset</button>
    </div>
  );
}
