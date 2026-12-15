-- Migration 018: Add Hindi abbreviation column to masters table for destination (place) names
-- Idempotent, safe to re-run.

alter table masters add column if not exists destination_hindi_abbreviation text;
-- ;;
-- Create index for faster lookups
create index if not exists masters_dest_hindi_abbr on masters (destination_hindi_abbreviation) where destination_hindi_abbreviation is not null;