import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { COOKIE, MAX_AGE, makeToken } from '@/lib/session';
export async function POST(req: Request) {
 const { user_id, password } = await req.json().catch(() => ({}));
 const [u] = await q<{ user_id: string; password_hash: string }>('select user_id, password_hash from users where user_id=$1', [String(user_id ?? '').trim()]);
 const ok = !!u && verifyPassword(String(password ?? ''), u.password_hash);
 if (!ok) { await new Promise(r => setTimeout(r, 800)); return NextResponse.json({ error: 'Wrong User ID or password' }, { status: 401 }); }
 const res = NextResponse.json({ ok: true });
 res.cookies.set(COOKIE, await makeToken(u.user_id), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE });
 return res;
}
