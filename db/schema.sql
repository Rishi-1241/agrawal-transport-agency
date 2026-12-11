create extension if not exists pg_trgm;

create table if not exists companies (
  id serial primary key,
  code text not null unique,
  name text not null
);
insert into companies(code,name) values ('CIL','CIL'),('KHPL','KHPL (Annadata)') on conflict do nothing;

-- one row per physical rack (one Excel file). Several racks may share an arrival date (seq).
create table if not exists racks (
  id serial primary key,
  company_id int not null references companies(id),
  rack_date date not null,              -- arrival date
  seq int not null default 1,
  name text,
  rr_qty_mt numeric(12,3),
  notes text,
  created_at timestamptz not null default now(),
  unique (company_id, rack_date, seq)
);

-- shared master data (party, dmo, place, truck, product, labourer), per company
create table if not exists masters (
  id serial primary key,
  company_id int not null references companies(id),
  kind text not null check (kind in ('party','dmo','place','truck','product','labourer')),
  name text not null,
  norm text not null,
  use_count int not null default 0,
  last_used timestamptz not null default now(),
  unique (company_id, kind, norm)
);
create index if not exists masters_lookup on masters (company_id, kind, use_count desc);
create index if not exists masters_trgm on masters using gin (norm gin_trgm_ops);

-- one row per truck/party line
create table if not exists dispatches (
  id bigserial primary key,
  rack_id int not null references racks(id) on delete cascade,
  company_id int not null references companies(id),
  row_no int,
  dispatch_date date not null,
  chit_no text,
  truck_id int references masters(id),
  product_id int references masters(id),
  party_id int references masters(id),
  dmo_id int references masters(id),
  place_id int references masters(id),
  bags int,
  qty_mt numeric(12,3),
  lr_no text,
  advance numeric(12,2),
  invoice_no text,
  distance numeric(10,2),
  rate numeric(10,2),
  contract_rate numeric(10,2),
  freight numeric(14,2),
  amount numeric(14,2),
  extra jsonb not null default '{}',
  remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists disp_rack on dispatches (rack_id, dispatch_date, row_no);
create index if not exists disp_party on dispatches (party_id, id desc);
create index if not exists disp_place on dispatches (place_id, id desc);
create index if not exists disp_company_date on dispatches (company_id, dispatch_date desc);
create index if not exists disp_truck on dispatches (truck_id);

-- bags loaded by each labourer for a dispatch row
create table if not exists dispatch_labour (
  dispatch_id bigint not null references dispatches(id) on delete cascade,
  labourer_id int not null references masters(id),
  bags int not null,
  primary key (dispatch_id, labourer_id)
);

-- unloading + rates per labourer per rack
create table if not exists rack_labour (
  rack_id int not null references racks(id) on delete cascade,
  labourer_id int not null references masters(id),
  unloading_bags int not null default 0,
  unloading_rate numeric(8,2) not null default 6,
  loading_rate numeric(8,2) not null default 0,
  primary key (rack_id, labourer_id)
);
create table if not exists labour_payments (
  id bigserial primary key,
  rack_id int not null references racks(id) on delete cascade,
  labourer_id int not null references masters(id),
  pay_date date not null default current_date,
  amount numeric(12,2) not null,
  kind text not null default 'payment',  -- payment | khuraki
  note text
);
create index if not exists lp_rack on labour_payments (rack_id);

-- one bill per dispatch row; bill number derived from id
create table if not exists bills (
  id bigserial primary key,
  dispatch_id bigint not null unique references dispatches(id) on delete cascade,
  company_id int not null references companies(id),
  created_at timestamptz not null default now()
);
