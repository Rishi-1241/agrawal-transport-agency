-- Migration 007: truck master remembers its last driver (auto-filled from Data Entry). Idempotent.
alter table masters add column if not exists driver_name text,
 add column if not exists driver_mobile text
