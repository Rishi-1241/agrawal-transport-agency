-- Sale type is no longer defaulted: a blank sale type is stored as NULL.
alter table dispatches alter column sale_type drop default
-- ;;
alter table dispatches alter column sale_type drop not null
