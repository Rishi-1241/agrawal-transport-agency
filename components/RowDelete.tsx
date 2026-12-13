'use client';
import { useRouter } from 'next/navigation';
// Removes a godown entry whose billty was never created (only shown for such rows).
export default function RowDelete({ id }: { id: number }) {
 const r = useRouter();
 return <button className="btn red sm" onClick={async () => { if (!confirm('Delete this entry?')) return; await fetch(`/api/dispatches/${id}`, { method: 'DELETE' }); r.refresh(); }}>Delete</button>;
}
