// English → Hindi (Devanagari) transliteration for the printed billty (Consignee, Ship To, To).
// Uses Google Input Tools (the engine behind "Google Input Tools" typing); data stays in English, only print/preview is converted.
// Words are converted one by one and cached in memory, so repeated parties/places never hit the network again.
const cache = new Map<string, string>();
const URL_BASE = 'https://inputtools.google.com/request?itc=hi-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8&app=rack&text=';

async function word(w: string): Promise<string> {
 const key = w.toUpperCase(); const hit = cache.get(key); if (hit) return hit;
 try {
 const r = await fetch(URL_BASE + encodeURIComponent(w), { signal: AbortSignal.timeout(2500) });
 const j = await r.json(); const out = j?.[0] === 'SUCCESS' ? j[1]?.[0]?.[1]?.[0] : undefined;
 if (typeof out === 'string' && out) { cache.set(key, out); if (cache.size > 5000) cache.delete(cache.keys().next().value!); return out; }
 } catch { /* offline / blocked: print the English as-is */ }
 return w;
}

export async function toHindi(text: string): Promise<string> {
 const parts = text.split(/(\s+|[-,./()&]+)/); // keep separators
 return (await Promise.all(parts.map(p => (/[A-Za-z]/.test(p) ? word(p) : p)))).join('');
}
