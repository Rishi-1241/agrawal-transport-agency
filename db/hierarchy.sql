-- Bill-to / party types / DLC list. Run after every migrate AND after `npm run import`. Idempotent.
-- Lists: parties are SOCIETY or PRIVATE. The Markfed centres (Nagod, Sherganj…) are DLCs, a separate list under their DMO head (Satna / Panna DMO).
-- A society entry picks its DLC at entry time (no fixed society → DLC link).
-- Priority 1: the Excel history (the "DMO" column of each row is the bill-to).
update masters m set parent_id = x.dmo_id from (
 select party_id, mode() within group (order by dmo_id) dmo_id from dispatches where party_id is not null and dmo_id is not null group by 1) x
 where m.id = x.party_id and m.kind = 'party' and m.parent_id is null
-- ;;
update masters set gstin = '23AABAT4628H1ZM', print_name = coalesce(print_name, 'MP STATE CO-OP MARKETING FEDERATION (MARKFED) - ' || name)
 where kind = 'dmo' and gstin is null and (name ilike '%dmo%' or norm in ('satna', 'panna', 'markfed'))
-- ;;
insert into masters(company_id, kind, name, norm, gstin, print_name)
 select c.id, 'dmo', x.n, lower(replace(x.n, ' ', '')), '23AABAT4628H1ZM', 'MP STATE CO-OP MARKETING FEDERATION (MARKFED) - ' || x.n
 from companies c, (values ('SATNA DMO'), ('PANNA DMO')) x(n)
 where not exists (select 1 from masters d where d.company_id = c.id and d.kind = 'dmo' and d.norm = lower(replace(x.n, ' ', '')))
-- ;;
-- DLC centres. A "party" that is really a centre (typed in earlier) moves to the DLC list. Stale DLC-typed parties that are not centres (e.g. MAIHAR MARKFED) are re-classified below.
update masters set category = null where kind = 'party' and category = 'DLC'
 and norm !~ '^(amarpatan|nagod|ucchehra|unchehra|devrajnagar|sherganj|civillines?|ajaigarh|pabai|pawai|gunnore|devendra?nagar|amanganj|raipura|panna)(markfed|mfd)?$'
-- ;;
update masters p set kind = 'dlc', category = 'DLC' where p.kind = 'party'
 and p.norm ~ '^(amarpatan|nagod|ucchehra|unchehra|devrajnagar|sherganj|civillines?|ajaigarh|pabai|pawai|gunnore|devendra?nagar|amanganj|raipura|panna)(markfed|mfd)?$'
 and not exists (select 1 from masters x where x.company_id = p.company_id and x.kind = 'dlc' and x.norm = p.norm)
-- ;;
-- entries that used such a party as the customer now carry it in the DLC field
update dispatches d set dlc_id = d.party_id, party_id = null from masters m where m.id = d.party_id and m.kind = 'dlc'
-- ;;
-- a centre that exists both as party and as DLC: entries move to the DLC, the duplicate party is dropped when unused
update dispatches d set dlc_id = x.id, party_id = null from masters p join masters x on x.company_id = p.company_id and x.kind = 'dlc' and x.norm = p.norm
 where d.party_id = p.id and p.kind = 'party' and p.norm ~ '^(amarpatan|nagod|ucchehra|unchehra|devrajnagar|sherganj|civillines?|ajaigarh|pabai|pawai|gunnore|devendra?nagar|amanganj|raipura|panna)(markfed|mfd)?$'
-- ;;
delete from masters p where p.kind = 'party' and p.norm ~ '^(amarpatan|nagod|ucchehra|unchehra|devrajnagar|sherganj|civillines?|ajaigarh|pabai|pawai|gunnore|devendra?nagar|amanganj|raipura|panna)(markfed|mfd)?$'
 and exists (select 1 from masters x where x.company_id = p.company_id and x.kind = 'dlc' and x.norm = p.norm)
 and not exists (select 1 from dispatches d where d.party_id = p.id)
-- ;;
-- legacy spellings (DEVRAJNAGAR MARKFED, AMARPATAN MARKFED PG…) take the reference name when that name is free
update masters x set name = ref.n, norm = lower(regexp_replace(ref.n, '[^A-Za-z0-9]', '', 'g'))
 from (values ('AMARPATAN MFD','amarpatan'),('NAGOD','nagod'),('UCCHEHRA','ucchehra|unchehra'),('DEVRAJNAGAR','devrajnagar'),('SHERGANJ','sherganj'),('CIVIL LINES','civillines?'),
 ('AJAIGARH','ajaigarh'),('PABAI','pabai|pawai'),('GUNNORE','gunnore'),('DEVENDNAGAR','devendra?nagar'),('AMANGANJ','amanganj'),('RAIPURA','raipura'),('PANNA','panna')) ref(n, key)
 where x.kind = 'dlc' and x.norm ~ ('^(' || ref.key || ')(markfed|mfd|markfedpg|pg)?$')
 and x.norm <> lower(regexp_replace(ref.n, '[^A-Za-z0-9]', '', 'g'))
 and not exists (select 1 from masters y where y.company_id = x.company_id and y.kind = 'dlc' and y.norm = lower(regexp_replace(ref.n, '[^A-Za-z0-9]', '', 'g')))
-- ;;
-- the reference list: create missing centres, link each to its DMO head
insert into masters(company_id, kind, name, norm, parent_id, category)
 select c.id, 'dlc', ref.n, lower(regexp_replace(ref.n, '[^A-Za-z0-9]', '', 'g')), d.id, 'DLC'
 from companies c cross join (values ('AMARPATAN MFD','amarpatan','satnadmo'),('NAGOD','nagod','satnadmo'),('UCCHEHRA','ucchehra|unchehra','satnadmo'),('DEVRAJNAGAR','devrajnagar','satnadmo'),
 ('SHERGANJ','sherganj','satnadmo'),('CIVIL LINES','civillines?','satnadmo'),('AJAIGARH','ajaigarh','pannadmo'),('PABAI','pabai|pawai','pannadmo'),('GUNNORE','gunnore','pannadmo'),
 ('DEVENDNAGAR','devendra?nagar','pannadmo'),('AMANGANJ','amanganj','pannadmo'),('RAIPURA','raipura','pannadmo'),('PANNA','panna','pannadmo')) ref(n, key, dmo)
 join masters d on d.company_id = c.id and d.kind = 'dmo' and d.norm = ref.dmo
 where not exists (select 1 from masters x where x.company_id = c.id and x.kind = 'dlc' and x.norm ~ ('^(' || ref.key || ')(markfed|mfd)?$'))
 on conflict (company_id, kind, norm) do nothing
-- ;;
update masters x set parent_id = d.id, category = 'DLC', unloading_rate = case when x.unloading_rate = 4 then null else x.unloading_rate end
 from (values ('amarpatan','satnadmo'),('nagod','satnadmo'),('ucchehra|unchehra','satnadmo'),('devrajnagar','satnadmo'),('sherganj','satnadmo'),('civillines?','satnadmo'),
 ('ajaigarh','pannadmo'),('pabai|pawai','pannadmo'),('gunnore','pannadmo'),('devendra?nagar','pannadmo'),('amanganj','pannadmo'),('raipura','pannadmo'),('panna','pannadmo')) ref(key, dmo), masters d
 where x.kind = 'dlc' and x.parent_id is null and x.norm ~ ('^(' || ref.key || ')') and d.company_id = x.company_id and d.kind = 'dmo' and d.norm = ref.dmo
-- ;;
-- Parties: bill-to is a Markfed DMO → SOCIETY, otherwise PRIVATE (legacy FOL / DLC / lower-case values are re-typed)
update masters p set category = case when (select d.gstin from masters d where d.id = p.parent_id) = '23AABAT4628H1ZM' then 'SOCIETY' else 'PRIVATE' end
 where p.kind = 'party' and (p.category is null or p.category in ('FOL', 'DLC', 'society', 'private', 'dlc'))
-- ;;
update masters set unloading_rate = 4 where kind = 'party' and category = 'SOCIETY' and unloading_rate is null
-- ;;
-- Entries: sale type follows the party; no party but a DLC → DLC sale
update dispatches d set sale_type = p.category from masters p where p.id = d.party_id and p.category in ('SOCIETY', 'PRIVATE') and d.sale_type is not null and d.sale_type <> 'PG' and d.sale_type is distinct from p.category
-- ;;
update dispatches set sale_type = 'DLC' where party_id is null and dlc_id is not null and sale_type is not null and sale_type is distinct from 'DLC'
-- ;;
update dispatches set sale_type = 'PRIVATE' where sale_type not in ('SOCIETY', 'PRIVATE', 'DLC', 'PG')
-- ;;
update dispatches d set dmo_id = coalesce((select p.parent_id from masters p where p.id = d.party_id), (select c.parent_id from masters c where c.id = d.dlc_id)) where d.dmo_id is null
-- ;;
-- Products: every UREA variant prints as the Coromandel name with HSN 31021000
insert into masters(company_id, kind, name, norm) select c.id, 'product', 'UREA', 'urea' from companies c where c.code = 'CIL' on conflict do nothing
-- ;;
update masters m set print_name = 'COROMANDEL UREA', hsn = '31021000'
 from companies c where c.id = m.company_id and c.code = 'CIL' and m.kind = 'product' and m.norm like '%urea%' and m.hsn is null
