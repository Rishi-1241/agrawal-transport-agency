-- Migration 008: products per rack (chosen when the rack is created; Data Entry offers only these) + login users. Idempotent.
create table if not exists rack_products (
 rack_id int not null references racks(id) on delete cascade,
 product_id int not null references masters(id),
 primary key (rack_id, product_id)
)
-- ;;
-- existing racks: keep the products already dispatched from them
insert into rack_products(rack_id, product_id)
select distinct rack_id, product_id from dispatches where product_id is not null
on conflict do nothing
-- ;;
-- racks with nothing yet (current CIL racks): mark one UREA product
insert into rack_products(rack_id, product_id)
select r.id, m.id from racks r join masters m on m.company_id = r.company_id and m.kind = 'product' and m.norm = 'kkn45purea'
where not exists (select 1 from rack_products x where x.rack_id = r.id)
-- ;;
create table if not exists users (
 id serial primary key,
 user_id text not null unique,
 password_hash text not null,
 created_at timestamptz not null default now()
)
