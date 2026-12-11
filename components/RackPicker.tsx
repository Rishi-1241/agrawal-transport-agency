'use client';
import { useRouter } from 'next/navigation';
export default function RackPicker({ racks, value }: { racks: { id: number; label: string }[]; value: number }) {
  const r = useRouter();
  return <div style={{ minWidth: 320, marginBottom: 12 }}><label>Rack</label>
    <select value={value} onChange={e => r.push(`/racks/wagons?rack=${e.target.value}`)}>{racks.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></div>;
}
