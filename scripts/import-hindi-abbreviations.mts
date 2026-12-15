// Import Hindi abbreviations from JSON file into masters table
// Run with: npm run import:hindi

import { neon } from '@neondatabase/serverless';
import { readFileSync } from 'node:fs';

const sql = neon(process.env.DATABASE_URL!);
const q = <T = any>(text: string, params: any[] = []) => sql.query(text, params) as Promise<T[]>;

async function importHindiAbbreviations() {
  const jsonPath = '/Users/prakharagrawal/rack/english_to_hindi_party.json';
  const raw = readFileSync(jsonPath, 'utf8');
  const mappings = JSON.parse(raw);

  console.log(`Loaded ${mappings.length} mappings from JSON`);

  // Deduplicate by english name (keep first occurrence)
  const uniqueMappings = new Map<string, string>();
  for (const m of mappings) {
    if (!uniqueMappings.has(m.english)) {
      uniqueMappings.set(m.english, m.hindi);
    }
  }
  console.log(`Unique mappings: ${uniqueMappings.size}`);

  let updated = 0;
  let notFound = 0;

  for (const [english, hindi] of uniqueMappings) {
    // Try to match by exact name first
    const result = await q(
      `update masters
       set entity_hindi_abbreviation = $1
       where name = $2
       and kind in ('party', 'dlc')
       and entity_hindi_abbreviation is distinct from $1
       returning id`,
      [hindi, english]
    );

    if (result.length > 0) {
      updated += result.length;
    } else {
      // Try case-insensitive match
      const result2 = await q(
        `update masters
         set entity_hindi_abbreviation = $1
         where upper(name) = upper($2)
         and kind in ('party', 'dlc')
         and entity_hindi_abbreviation is distinct from $1
         returning id`,
        [hindi, english]
      );

      if (result2.length > 0) {
        updated += result2.length;
      } else {
        notFound++;
        console.log(`NOT FOUND: "${english}"`);
      }
    }
  }

  console.log(`\nUpdated ${updated} records`);
  console.log(`Not found: ${notFound} records`);

  // Show some examples
  const examples = await q(
    `select name, entity_hindi_abbreviation, kind, category
     from masters
     where entity_hindi_abbreviation is not null
     and kind in ('party', 'dlc')
     order by name
     limit 20`
  );
  console.log('\nSample updated records:');
  for (const e of examples) {
    console.log(`  ${e.name} (${e.kind}/${e.category}) → ${e.entity_hindi_abbreviation}`);
  }
}

importHindiAbbreviations().catch(console.error);