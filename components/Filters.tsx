import LiveFilters from './LiveFilters';
import { rackLabel, PAGE, type SP } from '@/lib/queries';
import Link from 'next/link';
// Plain GET form (no JS needed): rack, date range, text search + pager.
export function Filters({ racks, sp, action, dlcs, keep }: { racks?: any[]; sp: SP; action: string; dlcs?: { id: number; label: string }[]; keep?: string[] }) {
  return <LiveFilters racks={racks?.map(r => ({ id: r.id, label: rackLabel(r) }))} sp={sp} action={action} invoice sale dlcs={dlcs} keep={keep} />;
}
export function Pager({ sp, page, n, action }: { sp: SP; page: number; n: number; action: string }) {
  const pages = Math.max(1, Math.ceil(n / PAGE));
  const href = (p: number) => `${action}?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(sp).filter(([, v]) => v)) as any), page: String(p) })}`;
  return <div className="row" style={{ marginTop: 10, alignItems: 'center' }}>
    {page > 1 && <Link className="btn ghost sm" href={href(page - 1)}>← Prev</Link>}
    <span className="mute">Page {page} of {pages}</span>
    {page < pages && <Link className="btn ghost sm" href={href(page + 1)}>Next →</Link>}</div>;
}
