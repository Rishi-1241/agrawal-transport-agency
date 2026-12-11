-- Ship To GSTIN (PRIVATE sales) saved on the builty and the bill.
alter table builties add column if not exists ship_gstin text
-- ;;
alter table bills add column if not exists ship_gstin text
