-- Migration 011: product code → name on bill + HSN (CIL). Idempotent.
-- A product's master row: name = product code (e.g. KKN45PUREA), print_name = name on the billty, hsn = HSN code.
-- New products: add the row in Master Data (Product tab) with its code, name on bill and HSN. No code change needed.
update masters m set print_name = 'COROMANDEL UREA', hsn = '31021000'
 from companies c
 where c.id = m.company_id and c.code = 'CIL' and m.kind = 'product' and upper(m.name) in ('KKN45PUREA', 'KKN45GUREA')
