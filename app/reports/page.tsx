import Link from 'next/link';
import { q } from '@/lib/db';
import { currentCompany, companyRacks, rackLabel, type SP } from '@/lib/queries';
import { runReport, REPORTS } from '@/lib/reports';
import LiveFilters from '@/components/LiveFilters';
import ReportTable from '@/components/ReportTable';

export default async function Reports({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams; const { id, cfg } = await currentCompany();
  const kind = REPORTS.some(r => r[0] === sp.r) ? sp.r! : 'rack';
  const [rep, racks, owners] = await Promise.all([
    runReport(kind, id, sp), companyRacks(id),
    q<{ id: number; name: string }>('select id,name from owners order by name'),
  ]);
  const keepQs = (o: Record<string, string>) => new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  const useRack = kind === 'labour' || kind === 'wagon' || kind === 'dmo' || kind === 'party' || kind === 'vehicle' || kind === 'owner';
  return <>
    <h2>Reports — {cfg.name}</h2>
    <div className="row" style={{ marginBottom: 12 }}>{REPORTS.map(([k, l]) => <Link key={k} className={'btn' + (k === kind ? '' : ' ghost')} href={`/reports?${keepQs({ r: k, g: '' })}`}>{l}</Link>)}</div>
    <LiveFilters key={kind} sp={sp} action="/reports" keep={['r', 'g']}
      racks={useRack ? racks.map(r => ({ id: r.id, label: rackLabel(r) })) : undefined}
      owners={kind === 'vehicle' || kind === 'owner' ? owners.map(o => ({ id: o.id, label: o.name })) : undefined}
      dateLabel={kind === 'rack' || kind === 'labour' || kind === 'wagon' ? 'Rack arrived' : 'Dispatched'}
      qLabel={{ rack: 'Search rack name / date', labour: 'Search labourer', dmo: 'Search DMO', party: 'Search party / society', vehicle: 'Search vehicle number', owner: 'Search motor malik', wagon: 'Search wagon no.' }[kind]} />
    <div className="row" style={{ marginBottom: 10, alignItems: 'center' }}>
      {kind === 'labour' && <div className="seg">
        <Link href={`/reports?${keepQs({ r: 'labour', g: '' })}`}><button className={sp.g !== 'labourer' ? 'on' : ''}>By rack</button></Link>
        <Link href={`/reports?${keepQs({ r: 'labour', g: 'labourer' })}`}><button className={sp.g === 'labourer' ? 'on' : ''}>By labourer</button></Link></div>}
      <a className="btn ghost sm" href={`/api/report-export?${keepQs({ r: kind })}`}>⬇ Export Excel</a>
      <span className="mute" style={{ fontSize: 12 }}>{rep.hint}</span>
    </div>
    <ReportTable rep={rep} />
  </>;
}
