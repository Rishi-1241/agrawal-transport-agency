import Link from 'next/link';
import { q } from '@/lib/db';
import { currentCompany, companyRacks, rackLabel, type SP } from '@/lib/queries';
import { runReport, REPORTS, REPORT_ALIAS } from '@/lib/reports';
import LiveFilters from '@/components/LiveFilters';
import ReportTable from '@/components/ReportTable';

export default async function Reports({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams; const { id, cfg } = await currentCompany();
  const godown = sp.sec === 'GODOWN'; const rackOnly = ['rack', 'labour', 'wagon']; // P/G Godown has no racks, wagons or labour
  const tabs = REPORTS.filter(([k]) => !(godown && rackOnly.includes(k)));
  const want = REPORT_ALIAS[sp.r ?? ''] ?? sp.r; const kind = tabs.some(r => r[0] === want) ? want! : tabs[0][0];
  const [rep, racks, owners] = await Promise.all([
    runReport(kind, id, sp), companyRacks(id),
    q<{ id: number; name: string }>('select id,name from owners order by name'),
  ]);
  const keepQs = (o: Record<string, string>) => new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  const useRack = kind !== 'rack' && !godown; const useSale = kind === 'day' || kind === 'dmo' || kind === 'product' || kind === 'owner';
  return <>
    <h2>Reports — {cfg.name}</h2>
    <div className="row" style={{ marginBottom: 12, alignItems: 'center' }}>
      <div className="seg">{([['', 'Rake'], ['GODOWN', 'P/G Godown']] as const).map(([v, l]) => <Link key={v} href={`/reports?${keepQs({ sec: v, rack: '', g: '', q: '' })}`}><button className={(godown ? 'GODOWN' : '') === v ? 'on' : ''}>{l}</button></Link>)}</div>
      <span className="mute" style={{ fontSize: 12 }}>{godown ? 'P/G Godown entries (no truck chit, no rack)' : 'Rake loading entries'}</span></div>
    <div className="row" style={{ marginBottom: 12 }}>{tabs.map(([k, l]) => <Link key={k} className={'btn' + (k === kind ? '' : ' ghost')} href={`/reports?${keepQs({ r: k, g: '' })}`}>{l}</Link>)}</div>
    <LiveFilters key={kind + (godown ? 'G' : '')} sp={sp} action="/reports" keep={['r', 'g', 'sec']}
      sale={useSale}
      noDates={kind !== 'rack' && kind !== 'labour' && kind !== 'wagon'}
      racks={useRack ? racks.map(r => ({ id: r.id, label: rackLabel(r) })) : undefined}
      owners={kind === 'owner' ? owners.map(o => ({ id: o.id, label: o.name })) : undefined}
      dateLabel={kind === 'rack' || kind === 'labour' || kind === 'wagon' ? 'Rack arrived' : 'Dispatched'}
      qLabel={{ rack: 'Search rack name / date', day: 'Search DMO / DLC / party', labour: 'Search labourer', dmo: 'Search DMO / DLC / party / society', product: 'Search product', owner: 'Search motor malik / vehicle', wagon: 'Search wagon no.' }[kind]} />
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
