-- Migration 012: sections. RACK (rake loading, truck chit → billty) and GODOWN (P/G godown: billty only, no truck chit). Idempotent.
-- Each section has its own code per company (stored here, not in code) and its own billty number series.
create table if not exists section_codes (
 company_id int not null references companies(id),
 section text not null check (section in ('RACK', 'GODOWN')),
 code text not null,
 primary key (company_id, section)
)
-- ;;
insert into section_codes(company_id, section, code)
 select c.id, s.section, s.code from companies c cross join (values ('RACK', 'HV83'), ('GODOWN', 'FV89')) as s(section, code)
 on conflict (company_id, section) do nothing
-- ;;
alter table dispatches add column if not exists section text not null default 'RACK'
-- ;;
alter table dispatches alter column rack_id drop not null
-- ;;
alter table dispatches drop constraint if exists dispatches_section_chk
-- ;;
alter table dispatches add constraint dispatches_section_chk check (section in ('RACK', 'GODOWN') and (section = 'GODOWN' or rack_id is not null))
-- ;;
create index if not exists disp_section on dispatches (company_id, section, dispatch_date desc)
-- ;;
alter table builties add column if not exists section text not null default 'RACK'
-- ;;
alter table builty_counters add column if not exists section text not null default 'RACK'
-- ;;
alter table builty_counters drop constraint if exists builty_counters_pkey
-- ;;
create unique index if not exists builty_counters_section on builty_counters (company_id, section)
-- ;;
alter table builties drop constraint if exists builties_company_id_builty_no_key
-- ;;
create unique index if not exists builties_company_section_no on builties (company_id, section, builty_no)
