-- Migration 014: stable rake id, wagon-allotment flag, tighter RACK / GODOWN separation. Idempotent.
-- rake_uid: permanent unique id per rake (RK-00001...), never reused or edited, independent of date / seq / name.
create sequence if not exists rake_uid_seq
-- ;;
alter table racks add column if not exists rake_uid text
-- ;;
alter table racks alter column rake_uid set default ('RK-' || lpad(nextval('rake_uid_seq')::text, 5, '0'))
-- ;;
update racks set rake_uid = 'RK-' || lpad(nextval('rake_uid_seq')::text, 5, '0') where rake_uid is null
-- ;;
create unique index if not exists racks_rake_uid on racks (rake_uid)
-- ;;
-- is_allotted: true when at least one wagon of the rake is allotted to a labourer (kept in step by syncUnloading in lib/rr.ts)
alter table racks add column if not exists is_allotted boolean not null default false
-- ;;
update racks r set is_allotted = exists (select 1 from rr_wagons w where w.rack_id = r.id and w.labourer_id is not null)
-- ;;
-- billty knows its rake directly (no need to go through the truck chit); GODOWN billties have none
alter table builties add column if not exists rack_id int references racks(id) on delete set null
-- ;;
update builties b set rack_id = d.rack_id from dispatches d where d.id = b.dispatch_id and b.rack_id is distinct from d.rack_id
-- ;;
create index if not exists builties_rack on builties (rack_id)
-- ;;
-- GODOWN rows never carry a rake or a truck chit; RACK rows always carry a rake
alter table dispatches drop constraint if exists dispatches_godown_chk
-- ;;
alter table dispatches add constraint dispatches_godown_chk check (section = 'RACK' or (rack_id is null and chit_no is null))
