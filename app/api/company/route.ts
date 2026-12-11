import { NextResponse } from 'next/server';
export async function POST(req: Request) {
  const { code } = await req.json();
  const res = NextResponse.json({ ok: true });
  res.cookies.set('co', code, { path: '/', maxAge: 31536000 });
  return res;
}
