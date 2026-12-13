import { NextResponse } from 'next/server';
import { toHindi } from '@/lib/hindi';

export async function POST(req: Request) {
 const { texts } = await req.json();
 if (!Array.isArray(texts) || texts.length > 10) return NextResponse.json({ error: 'texts: up to 10 strings' }, { status: 400 });
 const out = await Promise.all(texts.map(t => toHindi(String(t ?? '').slice(0, 200))));
 return NextResponse.json({ out });
}
