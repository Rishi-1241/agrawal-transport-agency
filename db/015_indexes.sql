-- Migration 015: extra indexes for the lookups the app does (filters, joins, wagon usage, search). Idempotent, no data change.
create index if not exists disp_product on dispatches (product_id)
-- ;;
create index if not exists disp_dlc on dispatches (dlc_id) where dlc_id is not null
-- ;;
create index if not exists disp_owner on dispatches (owner_id) where owner_id is not null
-- ;;
create index if not exists disp_rack_chit on dispatches (rack_id, chit_no)
-- ;;
create index if not exists disp_company_sale on dispatches (company_id, sale_type, dispatch_date desc)
-- ;;
create index if not exists disp_inv_pending on dispatches (company_id, dispatch_date desc) where invoice_no is null or invoice_no = ''
-- ;;
create index if not exists disp_chit_trgm on dispatches using gin (chit_no gin_trgm_ops)
-- ;;
create index if not exists disp_invoice_trgm on dispatches using gin (invoice_no gin_trgm_ops)
-- ;;
create index if not exists dl_labourer on dispatch_labour (labourer_id)
-- ;;
create index if not exists dl_wagon on dispatch_labour (wagon_no) where wagon_no is not null
-- ;;
create index if not exists rrw_labourer on rr_wagons (labourer_id) where labourer_id is not null
-- ;;
create index if not exists masters_parent on masters (parent_id) where parent_id is not null
-- ;;
create index if not exists masters_owner on masters (owner_id) where owner_id is not null
-- ;;
create index if not exists lp_labourer on labour_payments (labourer_id)
-- ;;
create index if not exists builties_section_date on builties (company_id, section, builty_date desc)
-- ;;
create index if not exists racks_company_date on racks (company_id, rack_date desc)
