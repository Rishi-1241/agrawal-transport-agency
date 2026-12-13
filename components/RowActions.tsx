'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
export default function RowActions({ id }: { id: number; builtyNo?: number | null }) {
  const r = useRouter();
  return <span style={{ display: 'inline-flex', gap: 6 }}>
    <Link className="btn ghost sm" href={`/entry/${id}`}>Edit</Link>
    <Link className="btn ghost sm" href={`/bills/${id}`}>Bill</Link>
    <button className="btn red sm" onClick={async () => { if (confirm('Delete this record?')) { await fetch(`/api/dispatches/${id}`, { method: 'DELETE' }); r.refresh(); } }}>Delete</button>
  </span>;
}
