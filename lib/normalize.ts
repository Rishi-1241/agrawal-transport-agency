// All input cleaning lives here: names, truck numbers, dates, numbers.
export function cleanName(s: unknown): string {
  return String(s ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
}
export const normKey = (s: unknown) => cleanName(s).replace(/[^A-Z0-9]/g, '').toLowerCase();

const TRUCK_FWD = /^([A-Z]{2}\d{1,2}[A-Z]{0,3})(\d{3,4})$/;   // MP19HA1852
const TRUCK_REV = /^(\d{3,4})([A-Z]{2}\d{1,2}[A-Z]{0,3})$/;   // 1852MP19HA
export function cleanTruck(s: unknown): string {
  const t = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!t) return '';
  let m = t.match(TRUCK_FWD);
  if (m) return `${m[1]}/${m[2]}`;
  m = t.match(TRUCK_REV);
  if (m) return `${m[2]}/${m[1]}`;
  return t;
}

export function cleanKind(kind: string, v: unknown): string {
  return kind === 'truck' ? cleanTruck(v) : cleanName(v);
}

// Accepts Date, "DD.MM.YYYY", "DD.MM.YY", "DD-MM-YYYY", "DD/MM/YYYY", "YYYY-MM-DD" → "YYYY-MM-DD"
export function toISODate(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(+v) ? null : v.toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})$/);
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
export function fmtDate(iso: string | Date | null | undefined): string {
  if (!iso) return '';
  const s = iso instanceof Date ? iso.toISOString().slice(0, 10) : String(iso).slice(0, 10);
  const [y, m, d] = s.split('-');
  return `${d}-${m}-${y}`;
}
export function num(v: unknown): number | null {
  if (v === '' || v == null) return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/,/g, ''));
  return isFinite(n) ? n : null;
}
export const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
