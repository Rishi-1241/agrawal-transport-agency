-- Migration 006: Builty (LR report). One builty per dispatch (truck chit), own per-company number series. Idempotent.
create table if not exists builty_counters (
 company_id int primary key references companies(id),
 last int not null default 0
)
-- ;;
create table if not exists builties (
 id bigserial primary key,
 dispatch_id bigint not null unique references dispatches(id) on delete cascade,
 company_id int not null references companies(id),
 builty_no int not null,
 builty_date date not null,
 consignor_name text, -- bhejne wale ka naam (bill to): the company, e.g. CIL
 consignor_gstin text,
 party_name text,
 motor_malik text,
 do_no text, -- delivery order number, optional
 truck_no text,
 product_code text,
 advance numeric(12,2),
 from_place text,
 to_place text,
 agency_name text,
 agency_phone text,
 agency_address text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (company_id, builty_no)
)
-- ;;
create index if not exists builties_company_date on builties (company_id, builty_date desc)

-- ;;
alter table builties add column if not exists bags int, add column if not exists qty_mt numeric(12,3)

-- ;;
alter table builties add column if not exists consignor text, add column if not exists ship_to text

-- ;;
alter table builties add column if not exists driver_mobile text
