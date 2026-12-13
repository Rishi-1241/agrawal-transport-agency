-- Migration 013: party contact number on the billty (optional, 10 digits). Driver mobile must be 10 digits; legacy 4-5 digit mobile values are cleared. Idempotent.
alter table builties add column if not exists party_contact_number text
-- ;;
update builties set driver_mobile = null where driver_mobile ~ '^\s*\d{4,5}\s*$'
-- ;;
update dispatches set driver_mobile = null where driver_mobile ~ '^\s*\d{4,5}\s*$'
-- ;;
update masters set driver_mobile = null where driver_mobile ~ '^\s*\d{4,5}\s*$'
-- ;;
update masters set contact_phone = null where contact_phone ~ '^\s*\d{4,5}\s*$'
