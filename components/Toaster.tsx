'use client';
import { useEffect, useState } from 'react';
// Global popup for every save / update / delete. Wraps fetch for state-changing /api calls:
// success → green popup (server `message` if given, else a default), failure → red popup with the server error.
// Non-JSON server errors (HTML 500 pages) are converted to JSON so callers never crash on .json().
// Lookups / previews: no state change worth a popup.
const SILENT = ['/api/bill-preview', '/api/builty-preview', '/api/rr-preview', '/api/hints', '/api/company'];
const WORD: Record<string, string> = { POST: 'Saved', PUT: 'Updated', PATCH: 'Updated', DELETE: 'Deleted' };
type T = { id: number; t: string; err: boolean };
export default function Toaster() {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    const orig = window.fetch; let n = 0;
    // same text already on screen → not added again (no stacking of identical popups)
    const show = (t: string, err: boolean) => { const id = ++n; setItems(p => p.some(x => x.t === t) ? p : [...p.slice(-3), { id, t, err }]); setTimeout(() => setItems(p => p.filter(x => x.id !== id)), err ? 5000 : 2500); };
    (window as any).appToast = show;
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
      const method = (init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase();
      let res = await orig(input, init);
      const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
      if (!path.startsWith('/api/')) return res;
      const isJson = (res.headers.get('content-type') ?? '').includes('json');
      if (!res.ok && !isJson) res = new Response(JSON.stringify({ error: `Server error (${res.status}) – please retry` }), { status: res.status, headers: { 'content-type': 'application/json' } });
      // x-quiet: the caller shows its own message. Lookups, previews and GETs never pop up.
      const quiet = new Headers(init?.headers).has('x-quiet') || method === 'GET' || SILENT.some(s => path.startsWith(s));
      if (quiet) return res;
      const j = await res.clone().json().catch(() => ({}));
      if (res.ok) show(j.message ?? `${WORD[method] ?? 'Done'} successfully ✓`, false);
      else show(method === 'DELETE' ? 'Error deleting, please try again' : 'Error saving, please try again', true);
      return res;
    };
    return () => { window.fetch = orig; };
  }, []);
  return <>{items.map((x, i) => <div key={x.id} className={'toast' + (x.err ? ' err' : '')} style={{ bottom: 20 + (items.length - 1 - i) * 52 }}>{x.t}</div>)}</>;
}
