-- Data entry changes: wagon number per labourer, and KKN45 products replacing the UREA variants on entry.
-- Old UREA / UREA G / GUREA rows are NOT deleted (past dispatches reference them); the app hides them from entry (lib/config.ts RETIRED_PRODUCTS).

-- wagon number chosen for each labourer on a dispatch (from the rack's RR wagon list, or typed)
alter table dispatch_labour add column if not exists wagon_no text
-- ;;
-- new CIL products for data entry. Print name / HSN copied from the UREA family (31021000) — verify on the bill.
insert into masters(company_id, kind, name, norm, print_name, hsn)
select c.id, 'product', x.name, lower(x.name), 'COROMANDEL UREA/GUREA/PUREA (45 KG)', '31021000'
from companies c, (values ('KKN45PUREA'), ('KKN45GUREA')) as x(name)
where c.code = 'CIL'
on conflict (company_id, kind, norm) do nothing
