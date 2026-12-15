import { neon } from '@neondatabase/serverless';
import { readFileSync } from 'node:fs';
const sql = neon(process.env.DATABASE_URL);
// schema.sql: statements split on ";\n". Later migrations (db/00N_*.sql): statements split on "-- ;;".
const reset = process.argv.includes('--reset');
if (reset && !process.argv.includes('--yes')) { console.error('Refusing: db reset deletes all racks, entries, bills and labour. Re-run with --yes'); process.exit(1); }
const files = [['db/schema.sql', /;\s*\n/], ['db/002_reports_sap.sql', /\n-- ;;\n/], ['db/003_rr_wagons_parties.sql', /\n-- ;;\n/], ['db/005_entry_wagon_products.sql', /\n-- ;;\n/], ['db/006_builties.sql', /\n-- ;;\n/], ['db/007_auto_masters.sql', /\n-- ;;\n/], ['db/008_rack_products_auth.sql', /\n-- ;;\n/], ['db/009_sale_type_nullable.sql', /\n-- ;;\n/], ['db/010_ship_gstin.sql', /\n-- ;;\n/], ['db/011_product_hsn_map.sql', /\n-- ;;\n/], ['db/012_sections.sql', /\n-- ;;\n/], ['db/013_party_contact.sql', /\n-- ;;\n/], ['db/014_rake_id_allotment.sql', /\n-- ;;\n/], ['db/015_indexes.sql', /\n-- ;;\n/], ['db/016_pg_sale_type.sql', /\n-- ;;\n/], ['db/017_hindi_abbreviation.sql', /\n-- ;;\n/], ['db/018_destination_hindi_abbreviation.sql', /\n-- ;;\n/]];
if (reset) files.push(['db/reset.sql', /\n-- ;;\n/]);
files.push(['db/hierarchy.sql', /\n-- ;;\n/]); // bill-to → party mapping + product print names (after every migrate / reset)
for (const [f, sep] of files) {
  const stmts = readFileSync(f, 'utf8').split(sep).map(s => s.replace(/^--.*$/gm, '').trim()).filter(Boolean);
  for (const s of stmts) await sql.query(s);
  console.log(f, 'ok', stmts.length, 'statements');
}
