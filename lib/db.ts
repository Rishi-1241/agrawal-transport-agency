import { neon } from '@neondatabase/serverless';
import { cleanKind, normKey } from './normalize';
import { LABOURERS, type Kind } from './config';

export const sql = neon(process.env.DATABASE_URL!);
export const q = <T = any>(text: string, params: any[] = []) => sql.query(text, params) as Promise<T[]>;

// Upsert a master value (typed text → id), bumping its usage count. Returns null for empty input.
export async function masterId(companyId: number, kind: Kind, raw: unknown): Promise<number | null> {
  const name = cleanKind(kind, raw);
  if (!name) return null;
  const r = await q<{ id: number }>(
    `insert into masters(company_id,kind,name,norm) values ($1,$2,$3,$4)
     on conflict (company_id,kind,norm) do update set use_count=masters.use_count+1,last_used=now() returning id`,
    [companyId, kind, name, normKey(name)]);
  return r[0].id;
}
export const companyByCode = async (code: string) => (await q<{ id: number; code: string; name: string }>('select * from companies where code=$1', [code]))[0];

// Makes sure the standard Excel labourers exist for a company (no-op when they already do) and gives the Excel order for sorting.
export async function ensureLabourers(companyId: number) {
  await q(`insert into masters(company_id,kind,name,norm) select $1,'labourer',n,lower(n) from unnest($2::text[]) n on conflict (company_id,kind,norm) do nothing`, [companyId, LABOURERS]);
}
export const LABOUR_ORDER = `coalesce(array_position(array['${LABOURERS.join("','")}']::text[], name), 999)`;

// Products a rack carries (Data Entry offers only these). New names are added to the product master automatically.
export async function setRackProducts(rackId: number, companyId: number, names: unknown) {
 const ids: number[] = [];
 for (const n of Array.isArray(names) ? names : []) { const id = await masterId(companyId, 'product', n); if (id && !ids.includes(id)) ids.push(id); }
 await q('delete from rack_products where rack_id=$1', [rackId]);
 if (ids.length) await q('insert into rack_products(rack_id, product_id) select $1, unnest($2::int[]) on conflict do nothing', [rackId, ids]);
}
export async function rackProducts(rackIds: number[]) {
 const out: Record<number, string[]> = {};
 if (!rackIds.length) return out;
 for (const r of await q<{ rack_id: number; name: string }>('select rp.rack_id, m.name from rack_products rp join masters m on m.id=rp.product_id where rp.rack_id = any($1::int[]) order by m.name', [rackIds])) (out[r.rack_id] ??= []).push(r.name);
 return out;
}
