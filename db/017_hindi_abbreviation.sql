-- Migration 017: Add Hindi abbreviation column to masters table for party/DLC names
-- Idempotent, safe to re-run.

alter table masters add column if not exists entity_hindi_abbreviation text;
-- ;;
-- Create index for faster lookups
create index if not exists masters_hindi_abbr on masters (entity_hindi_abbreviation) where entity_hindi_abbreviation is not null;