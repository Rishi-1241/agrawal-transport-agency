-- Migration 016: P/G is its own sale type (PG), never PRIVATE. Idempotent, safe to re-run.
-- Earlier runs of hierarchy.sql reset PG entries to the party's category (PRIVATE / SOCIETY); hierarchy.sql now skips PG,
-- and this migration restores the entries that were already overwritten.
-- 1) The default P/G party (config PG_DEFAULT_PARTY = BUFFER GODOWN SATNA) is a P/G party: it leaves the Private / Society lists.
update masters set category = 'PG'
 where kind = 'party' and norm = 'buffergodownsatna' and category is distinct from 'PG'
-- ;;
-- 2) Entries made to a P/G party are P/G sales: party only, no DLC (same rule as lib/dispatch.ts).
update dispatches d set sale_type = 'PG', dlc_id = null
 from masters p
 where p.id = d.party_id and p.kind = 'party' and p.category = 'PG' and d.sale_type is distinct from 'PG'
