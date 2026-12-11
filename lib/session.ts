// Signed session cookie (HMAC-SHA256, Web Crypto → works in middleware and route handlers). Token = "userId.expiryMs.signature".
export const COOKIE = 'session';
export const MAX_AGE = 60 * 60 * 24 * 7; // 7 days
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function sign(data: string) {
 const secret = process.env.AUTH_SECRET; if (!secret) throw new Error('AUTH_SECRET is not set');
 const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
 return hex(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
export async function makeToken(userId: string) { const body = `${encodeURIComponent(userId)}.${Date.now() + MAX_AGE * 1000}`; return `${body}.${await sign(body)}`; }
export async function verifyToken(t?: string): Promise<string | null> {
 if (!t) return null; const i = t.lastIndexOf('.'); if (i < 0) return null;
 const body = t.slice(0, i); const [u, exp] = body.split('.');
 try { if (!same(await sign(body), t.slice(i + 1)) || !(+exp > Date.now())) return null; return decodeURIComponent(u); } catch { return null; }
}
