import Link from 'next/link';
// Rack Management sections: list · new rack (RR upload) · wagon allotment.
export default function RackTabs({ active }: { active: 'list' | 'new' | 'wagons' }) {
  const T = [['list', '/racks', 'Racks'], ['new', '/racks/new', '+ New Rack'], ['wagons', '/racks/wagons', 'Wagon Allotment']] as const;
  return <div className="row" style={{ marginBottom: 14 }}>{T.map(([k, h, l]) => <Link key={k} href={h} className={'btn' + (k === active ? '' : ' ghost')}>{l}</Link>)}</div>;
}
