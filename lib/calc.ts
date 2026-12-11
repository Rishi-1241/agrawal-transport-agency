import type { CompanyConfig } from './config';
// Re-runs only the rules affected by the field that changed (no loops; the edited field is never overwritten).
export function applyRules(cfg: CompanyConfig, vals: Record<string, any>, changed: string) {
  const out = { ...vals };
  const seen = new Set([changed]);
  const queue = [changed];
  while (queue.length) {
    const k = queue.shift()!;
    for (const r of cfg.rules) {
      if (!r.deps.includes(k) || seen.has(r.target)) continue;
      const v = r.fn(out);
      out[r.target] = v == null ? '' : v;
      seen.add(r.target);
      queue.push(r.target);
    }
  }
  return out;
}
// Full recompute used by the importer: derive only what's missing from base inputs
export function fillMissing(cfg: CompanyConfig, vals: Record<string, any>, order: string[]) {
  const out = { ...vals };
  for (const t of order) {
    const r = cfg.rules.find(x => x.target === t && x.deps.every(d => out[d] != null && out[d] !== ''));
    if (r && (out[t] == null || out[t] === '')) { const v = r.fn(out); if (v != null) out[t] = v; }
  }
  return out;
}

// Rack stock: incoming = bags on the RR wagons (else RR MT converted); outgoing = dispatched; remaining = incoming − outgoing.
export function stockOf(wagonBags: any, rrMt: any, outBags: any, kg: number) {
 const inc = wagonBags != null && +wagonBags > 0 ? +wagonBags : rrMt != null && +rrMt > 0 ? Math.round((+rrMt * 1000) / kg) : null;
 const out = +(outBags ?? 0);
 return { incoming: inc, outgoing: out, remaining: inc == null ? null : inc - out };
}

// Splits wagons (in sl. no order) into consecutive equal blocks: 21 wagons / 7 labourers → 3 each; the remainder goes one-each to the first labourers.
export function allot<T>(wagons: T[], labourers: number[]): (number | null)[] {
  if (!labourers.length) return wagons.map(() => null);
  const n = wagons.length, L = labourers.length, base = Math.floor(n / L), extra = n % L, out: number[] = [];
  labourers.forEach((l, i) => { for (let k = 0; k < base + (i < extra ? 1 : 0); k++) out.push(l); });
  return out;
}

