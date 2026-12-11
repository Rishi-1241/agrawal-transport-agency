-- DESTRUCTIVE: clears all rack / dispatch / bill / labour / SAP data and the old auto-learned master entries,
-- then db/hierarchy.sql re-seeds DMOs / societies / products. Run only on purpose:  npm run db:reset -- --yes
-- Then `npm run import` re-loads the Excel racks with the new schema (party ↔ bill-to mapping is taken from them).
truncate bills, sap_deliveries, dispatch_labour, labour_payments, rack_labour, rr_wagons, dispatches, racks restart identity cascade
-- ;;
update lr_counters set last = 0
-- ;;
delete from masters where kind in ('party','dmo','place','product','dlc')

-- ;;
update builty_counters set last = 0
