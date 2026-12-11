// Detail columns per Master Data list (same keys as masters table columns and /api/masters PATCH).
export type MF = { k: string; label: string; t: 'text' | 'number' | 'parent' | 'select'; options?: string[]; w?: number };
const contact: MF[] = [{ k: 'contact_name', label: 'Contact name', t: 'text' }, { k: 'contact_phone', label: 'Contact no.', t: 'text', w: 120 }];
export const MASTER_COLS: Record<string, MF[]> = {
  party: [{ k: 'parent_id', label: 'Bill To (DMO / Dealer)', t: 'parent' }, { k: 'category', label: 'Type', t: 'select', options: ['SOCIETY', 'PRIVATE', 'PG'] },
    { k: 'gstin', label: 'GSTIN', t: 'text', w: 160 }, { k: 'unloading_rate', label: 'Unloading ₹/bag', t: 'number' }, ...contact],
  dmo: [{ k: 'rate', label: 'Freight ₹/MT', t: 'number' }, { k: 'gstin', label: 'GSTIN', t: 'text', w: 160 }, { k: 'print_name', label: 'Name on bill', t: 'text', w: 240 },
    { k: 'unloading_rate', label: 'Unloading ₹/bag', t: 'number' }, ...contact],
  product: [{ k: 'print_name', label: 'Name on bill', t: 'text', w: 260 }, { k: 'hsn', label: 'HSN', t: 'text', w: 110 }],
  dlc: [{ k: 'parent_id', label: 'DMO head (Bill To)', t: 'parent' }, { k: 'gstin', label: 'GSTIN', t: 'text', w: 160 }, { k: 'unloading_rate', label: 'Unloading ₹/bag', t: 'number' }, ...contact],
  truck: [{ k: 'driver_name', label: 'Last driver', t: 'text', w: 140 }, { k: 'driver_mobile', label: 'Driver mobile', t: 'text', w: 120 }],
 labourer: [{ k: 'rate', label: 'Cost ₹/bag', t: 'number' }],
};
