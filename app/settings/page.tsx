import Link from 'next/link';
import { q, ensureLabourers, LABOUR_ORDER } from '@/lib/db';
import { currentCompany, type SP } from '@/lib/queries';
import MasterRow from '@/components/MasterRow';
import MasterAdd from '@/components/MasterAdd';
import OwnersPanel from '@/components/OwnersPanel';
import UnloadingSetting from '@/components/UnloadingSetting';
import { MASTER_COLS } from '@/components/masterFields';

const TABS = [['party', 'Parties: Society / Private'], ['dlc', 'DLC (Markfed centres)'], ['dmo', 'Bill To: DMO / Dealers & Freight'], ['place', 'Places'], ['truck', 'Vehicles & Motor Malik'], ['product', 'Products & HSN'], ['labourer', 'Labourers & Cost'], ['owner', 'Motor Malik (Owners)'], ['settings', 'Settings']];
const SINGULAR: Record<string, string> = { party: 'party / society', dmo: 'bill-to (DMO / dealer)', dlc: 'DLC', place: 'place', truck: 'truck', product: 'product', labourer: 'labourer' };

export default async function MasterData({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams; const { id, cfg } = await currentCompany(); const tab = sp.kind ?? 'party';
  const owners = await q<{ id: number; name: string; trucks: number }>(`select o.id, o.name, (select count(*) from masters m where m.owner_id=o.id)::int trucks from owners o order by o.name`).catch(() => []);
  let body: React.ReactNode;
  if (tab === 'owner') body = <OwnersPanel owners={owners} />;
  else if (tab === 'settings') {
    const [c] = await q('select unloading_rate from companies where id=$1', [id]);
    body = <><UnloadingSetting value={c.unloading_rate} company={cfg.name} />
      <div className="card mute">Bags → MT uses <b>{cfg.kgPerBag} kg</b> per bag for {cfg.name}. Freight rates are set per bill-to (DMO / Dealer tab); labour cost per labourer (Labourers tab). Unloading ₹/bag charged on an entry: entry → party → DMO → this default.</div></>;
  } else {
    if (tab === 'labourer') await ensureLabourers(id);
    const p: any[] = [id, tab]; let w = 'company_id=$1 and kind=$2';
    if (sp.q?.trim()) { p.push(`%${sp.q.trim()}%`); w += ' and name ilike $3'; }
    const rows = await q(`select * from masters where ${w} order by ${tab === 'labourer' ? LABOUR_ORDER + ',' : ''} use_count desc, name limit 500`, p);
    const parents = (tab === 'party' || tab === 'dlc') ? await q<{ id: number; name: string }>(`select id,name from masters where company_id=$1 and kind='dmo' order by use_count desc, name`, [id]) : [];
    body = <>
      <MasterAdd kind={tab} label={SINGULAR[tab]} owners={owners} parents={parents} />
      {tab === 'party' && <p className="mute">Type decides which list a party shows in Data Entry: SOCIETY, PRIVATE or PG (P/G parties are used for P/G sales). Bill To is its DMO head (Satna / Panna DMO) or dealer; societies get ₹4 unloading. Markfed centres are in the DLC tab; a society entry picks its DLC at entry time.</p>}
      {tab === 'dmo' && <p className="mute">Freight rate per MT for each DMO / city (e.g. SATNA ₹230). It fills the Freight Rate on every new entry for that DMO, and drives Remaining Balance. Entries can still override it.</p>}
      <form className="row" style={{ marginBottom: 10 }}><input type="hidden" name="kind" value={tab} /><div><input name="q" placeholder="Search…" defaultValue={sp.q} /></div><button className="btn ghost">Search</button></form>
      <div className="tw"><table><thead><tr><th>Name</th>{(MASTER_COLS[tab] ?? []).map(c => <th key={c.k} className={c.t === 'number' ? 'n' : ''}>{c.label}</th>)}{tab === 'truck' && <th>Motor Malik</th>}<th className="n">Times used</th><th></th></tr></thead>
        <tbody>{rows.map((m: any) => <MasterRow key={m.id} m={m} kind={tab} owners={owners} parents={parents} />)}</tbody></table></div></>;
  }
  return <>
    <h2>Master Data — {cfg.name}</h2>
    <div className="row" style={{ marginBottom: 12 }}>{TABS.map(([k, l]) => <Link key={k} className={'btn' + (k === tab ? '' : ' ghost')} href={`/settings?kind=${k}`}>{l}</Link>)}</div>
    {body}
  </>;
}
