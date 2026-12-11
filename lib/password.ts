import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
export const hashPassword = (pw: string) => { const salt = randomBytes(16); return `scrypt$${salt.toString('hex')}$${scryptSync(pw, salt, 64).toString('hex')}`; };
export function verifyPassword(pw: string, stored: string) {
 const [, s, h] = stored.split('$'); if (!s || !h) return false;
 const a = Buffer.from(h, 'hex'), b = scryptSync(pw, Buffer.from(s, 'hex'), 64);
 return a.length === b.length && timingSafeEqual(a, b);
}
