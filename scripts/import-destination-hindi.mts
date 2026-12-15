// Import destination Hindi abbreviations from JSON file into masters table
// Run with: npm run import:destination-hindi

import { neon } from '@neondatabase/serverless';
import { readFileSync } from 'node:fs';

const sql = neon(process.env.DATABASE_URL!);
const q = <T = any>(text: string, params: any[] = []) => sql.query(text, params) as Promise<T[]>;

async function importDestinationHindiAbbreviations() {
  const jsonPath = '/Users/prakharagrawal/rack/destination_hindi_abbreviations.json';
  const raw = readFileSync(jsonPath, 'utf8');
  const mappings = JSON.parse(raw);

  console.log(`Loaded ${mappings.length} destination mappings from JSON`);

  // Get all companies
  const companies = await q<{ id: number; code: string }>('select id, code from companies');
  console.log(`Found ${companies.length} companies:`, companies.map(c => c.code).join(', '));

  let updated = 0;
  let inserted = 0;
  let notFound = 0;

  for (const company of companies) {
    console.log(`\nProcessing company: ${company.code} (id: ${company.id})`);
    
    for (const m of mappings) {
      const english = m.destination;
      const hindi = m.hindi_abbreviation;

      // Try to match by exact name first (case-insensitive)
      const result = await q(
        `update masters 
         set destination_hindi_abbreviation = $1 
         where company_id = $2 
         and kind = 'place' 
         and upper(name) = upper($3)
         and destination_hindi_abbreviation is distinct from $1
         returning id`,
        [hindi, company.id, english]
      );

      if (result.length > 0) {
        updated += result.length;
        continue;
      }

      // Try to match by norm (normalized name)
      const normResult = await q(
        `update masters 
         set destination_hindi_abbreviation = $1 
         where company_id = $2 
         and kind = 'place' 
         and upper(norm) = upper($3)
         and destination_hindi_abbreviation is distinct from $1
         returning id`,
        [hindi, company.id, english.toLowerCase().replace(/[^a-z0-9]/g, '')]
      );

      if (normResult.length > 0) {
        updated += normResult.length;
        continue;
      }

      // If not found, insert as new place
      const insertResult = await q(
        `insert into masters (company_id, kind, name, norm, destination_hindi_abbreviation)
         values ($1, 'place', $2, $3, $4)
         on conflict (company_id, kind, norm) do update 
           set destination_hindi_abbreviation = EXCLUDED.destination_hindi_abbreviation
         returning id`,
        [company.id, english, english.toLowerCase().replace(/[^a-z0-9]/g, ''), hindi]
      );

      if (insertResult.length > 0) {
        inserted += insertResult.length;
      } else {
        notFound++;
        console.log(`  FAILED: "${english}"`);
      }
    }
  }

  console.log(`\n=== Summary ===`);
  console.log(`Updated existing places: ${updated}`);
  console.log(`Inserted new places: ${inserted}`);
  console.log(`Failed: ${notFound}`);

  // Show some examples
  const examples = await q(
    `select m.name, m.destination_hindi_abbreviation, m.kind, c.code as company
     from masters m
     join companies c on c.id = m.company_id
     where m.destination_hindi_abbreviation is not null 
     and m.kind = 'place'
     order by m.name
     limit 30`
  );
  console.log('\nSample updated/inserted records:');
  for (const e of examples) {
    console.log(`  [${e.company}] ${e.name} → ${e.destination_hindi_abbreviation}`);
  }
}

importDestinationHindiAbbreviations().catch(console.error);