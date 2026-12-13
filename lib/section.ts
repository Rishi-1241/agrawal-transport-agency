import { q } from './db';

// RACK = rake loading (truck chit → billty). GODOWN = P/G godown (billty only, no truck chit).
export type Section = 'RACK' | 'GODOWN';
export const SECTIONS_LIST: Section[] = ['RACK', 'GODOWN'];
export const SECTION_LABEL: Record<Section, string> = { RACK: 'Rake', GODOWN: 'P/G Godown' };
export const asSection = (v: unknown): Section => (v === 'GODOWN' ? 'GODOWN' : 'RACK');
export type SectionCodes = Record<Section, string>;

// Section codes live in the section_codes table (Master data), never hard-coded. Falls back to '' if a row is missing.
export async function sectionCodes(companyId: number): Promise<SectionCodes> {
 const rows = await q<{ section: Section; code: string }>('select section, code from section_codes where company_id=$1', [companyId]);
 const out: SectionCodes = { RACK: '', GODOWN: '' };
 for (const r of rows) out[r.section] = r.code;
 return out;
}
