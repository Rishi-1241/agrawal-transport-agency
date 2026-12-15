import { q } from './db';
import { normKey } from './normalize';

// Hindi names stored on the masters: entity_hindi_abbreviation (party/dlc, db 017) and destination_hindi_abbreviation (place, db 018).
// Keyed by the English name as it prints, so a name changed on the billty no longer matches and falls back to Google.
export async function hindiFromDb(companyId: number, names: string[]): Promise<{ party: Record<string, string>; place: Record<string, string> }> {
 const out = { party: {} as Record<string, string>, place: {} as Record<string, string> };
 const uniq = [...new Set(names.filter(Boolean))];
 await Promise.all(uniq.map(async name => {
 const rows = await q<{ kind: string; entity: string | null; dest: string | null }>(
 `select kind, entity_hindi_abbreviation entity, destination_hindi_abbreviation dest
 from masters where company_id=$1 and norm=$2 and kind in ('party','dlc','place')`,
 [companyId, normKey(name)]);
 for (const r of rows) {
 if (r.kind === 'place') { if (r.dest) out.place[name] = r.dest; }
 else if (r.entity) out.party[name] = r.entity;
 }
 }));
 return out;
}
