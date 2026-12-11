-- Migration 003: RR upload + wagon mapping, party hierarchy (DMO → society), contacts, DLC master, new bill fields. Idempotent.
alter table racks add column if not exists rr_no text, add column if not exists rr_file text
-- ;;
-- RR (railway receipt) wagon lines from the uploaded Excel, SATNA destination only, stored as in the file
create table if not exists rr_wagons (
 id bigserial primary key,
 rack_id int not null references racks(id) on delete cascade,
 sl_no int,
 wagon_no text not null,
 wagon_type text,
 product text,
 bags int,
 qty_mt numeric(12,3),
 destination text,
 rr_no text,
 delivery_no text,
 invoice_no text,
 product_value numeric(14,2),
 gst numeric(14,2),
 net_amount numeric(14,2),
 labourer_id int references masters(id) on delete set null, -- wagon → labourer allotment (unloading)
 unique (rack_id, wagon_no)
)
-- ;;
create index if not exists rr_wagons_rack on rr_wagons (rack_id, sl_no)
-- ;;
alter table masters drop constraint if exists masters_kind_check
-- ;;
alter table masters add constraint masters_kind_check check (kind in ('party','dmo','place','truck','product','labourer','dlc'))
-- ;;
-- party: parent_id = DMO (society) or null (private). dmo: gstin = Markfed GSTIN, print_name = bill-to name. product: print_name + hsn.
alter table masters add column if not exists parent_id int references masters(id) on delete set null,
 add column if not exists category text, -- party: SOCIETY | PRIVATE | FOL (same values as dispatches.sale_type)
 add column if not exists contact_name text,
 add column if not exists contact_phone text,
 add column if not exists gstin text,
 add column if not exists print_name text,
 add column if not exists hsn text,
 add column if not exists unloading_rate numeric(8,2) -- ₹/bag charged for unloading (party → DMO → company default)
-- ;;
alter table owners add column if not exists phone text
-- ;;
alter table dispatches add column if not exists sale_type text not null default 'SOCIETY', -- SOCIETY | PRIVATE | FOL
 add column if not exists dlc_id int references masters(id),
 add column if not exists owner_id int references owners(id) on delete set null, -- motor malik at time of trip
 add column if not exists driver_name text,
 add column if not exists driver_mobile text,
 add column if not exists from_place text,
 add column if not exists ship_to text,
 add column if not exists bill_gstin text, -- GSTIN of the bill-to party (auto from DMO/dealer or party, editable)
 add column if not exists unloading_rate numeric(8,2)
-- ;;
-- move legacy DLC text into the DLC master; STA No. is retired
insert into masters(company_id,kind,name,norm) select distinct company_id,'dlc',upper(trim(extra->>'dlc_name')),regexp_replace(lower(trim(extra->>'dlc_name')),'[^a-z0-9]','','g')
 from dispatches where coalesce(trim(extra->>'dlc_name'),'') <> '' on conflict (company_id,kind,norm) do nothing
-- ;;
update dispatches d set dlc_id = m.id from masters m where m.company_id=d.company_id and m.kind='dlc' and m.norm=regexp_replace(lower(trim(d.extra->>'dlc_name')),'[^a-z0-9]','','g') and d.dlc_id is null
-- ;;
update dispatches set extra = extra - 'dlc_name' - 'sta_no' where extra ? 'dlc_name' or extra ? 'sta_no'
-- ;;
create index if not exists disp_dmo on dispatches (dmo_id)
-- ;;
-- billing record: what was printed on each bill (bill-to / GSTINs / ship-to), refreshed whenever the bill is opened
alter table bills add column if not exists bill_to text, add column if not exists bill_gstin text, add column if not exists ship_to text,
 add column if not exists contractor_gstin text, add column if not exists company_gstin text, add column if not exists printed_at timestamptz
