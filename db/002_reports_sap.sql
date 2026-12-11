-- Migration 002: LR auto-number, DMO freight rates, labour cost, owners, SAP invoice reconciliation. Idempotent.
create table if not exists owners (
  id serial primary key,
  name text not null unique
)
-- ;;
alter table masters add column if not exists rate numeric(10,2)
-- ;;
alter table masters add column if not exists owner_id int references owners(id) on delete set null
-- ;;
alter table companies add column if not exists unloading_rate numeric(8,2) not null default 6
-- ;;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='dispatches' and column_name='lr_no' and data_type='text') then
    alter table dispatches rename column lr_no to lr_legacy;
    alter table dispatches add column lr_no int;
    -- keep the first occurrence of every clean numeric LR per company
    update dispatches d set lr_no = x.lr_legacy::int from (
      select id, lr_legacy, row_number() over (partition by company_id, lr_legacy order by dispatch_date, id) rn
      from dispatches where lr_legacy ~ '^[0-9]{1,9}$') x where d.id = x.id and x.rn = 1;
    -- everything else (blank, NA, EX, duplicates) gets the next free number, in rack/date order
    with mx as (select company_id, coalesce(max(lr_no),0) m from dispatches group by 1),
    todo as (select d.id, d.company_id, row_number() over (partition by d.company_id order by r.rack_date, r.seq, d.dispatch_date, d.row_no nulls last, d.id) rn
             from dispatches d join racks r on r.id = d.rack_id where d.lr_no is null)
    update dispatches d set lr_no = mx.m + todo.rn from todo join mx on mx.company_id = todo.company_id where d.id = todo.id;
    update dispatches set extra = extra || jsonb_build_object('legacy_lr', lr_legacy)
      where lr_legacy is not null and lr_legacy <> lr_no::text;
    alter table dispatches alter column lr_no set not null;
    create unique index if not exists dispatches_company_lr on dispatches (company_id, lr_no);
    alter table dispatches drop column lr_legacy;
  end if;
end $$
-- ;;
create table if not exists lr_counters (
  company_id int primary key references companies(id),
  last int not null default 0
)
-- ;;
insert into lr_counters (company_id, last)
  select c.id, coalesce((select max(lr_no) from dispatches d where d.company_id = c.id), 0) from companies c
  on conflict (company_id) do update set last = greatest(lr_counters.last, excluded.last)
-- ;;
update dispatches set invoice_no = null where invoice_no is not null and invoice_no !~ '[0-9]'
-- ;;
create table if not exists sap_deliveries (
  id bigserial primary key,
  company_id int not null references companies(id),
  delivery_no text not null,
  invoice_no text,
  order_no text,
  truck text,
  delivery_date date,
  qty_mt numeric(12,3),
  city text,
  receiving_plant text,
  material text,
  source_file text,
  dispatch_id bigint unique references dispatches(id) on delete set null,
  match_rule text,
  uploaded_at timestamptz not null default now(),
  unique (company_id, delivery_no)
)
-- ;;
create index if not exists sap_unmatched on sap_deliveries (company_id) where dispatch_id is null
-- ;;
alter table rack_labour drop column if exists unloading_rate, drop column if exists loading_rate
-- ;;
insert into owners (name) values ('RAMESH TIWARI'), ('SURESH PATEL'), ('MAHENDRA SINGH'), ('ANIL KUSHWAHA'), ('RAJESH DWIVEDI') on conflict do nothing
-- ;;
with o as (select id, row_number() over (order by id) - 1 as k, count(*) over () as cnt from owners)
  update masters m set owner_id = o.id from o where m.kind = 'truck' and m.owner_id is null and o.k = abs(hashtext(m.norm)) % o.cnt
-- ;;
update masters m set rate = x.r from (
  select dmo_id, (mode() within group (order by contract_rate)) r from dispatches where contract_rate is not null and dmo_id is not null group by dmo_id) x
  where m.id = x.dmo_id and m.kind = 'dmo' and m.rate is null
