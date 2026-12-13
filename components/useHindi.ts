'use client';
import { useEffect, useState } from 'react';
// Hindi version of the given English texts for the printed billty; shows the English until it arrives.
// `pending` is true while a conversion is in flight (AutoPrint waits for it).
const cache = new Map<string, string>();
export function useHindi(texts: string[]) {
 const [, bump] = useState(0);
 const key = texts.join('\u0001');
 const missing = texts.filter(t => t && !cache.has(t));
 useEffect(() => {
 const need = [...new Set(texts.filter(t => t && !cache.has(t)))]; if (!need.length) return;
 let live = true;
 fetch('/api/transliterate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texts: need }) })
 .then(r => r.json()).then(j => { need.forEach((t, i) => cache.set(t, j.out?.[i] || t)); if (live) bump(n => n + 1); })
 .catch(() => { need.forEach(t => cache.set(t, t)); if (live) bump(n => n + 1); });
 return () => { live = false; };
 }, [key]);
 return { hi: texts.map(t => cache.get(t) ?? t), pending: missing.length > 0 };
}
