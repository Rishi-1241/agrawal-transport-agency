import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, verifyToken } from '@/lib/session';
// Everything except the login page / login API requires a valid session.
export async function middleware(req: NextRequest) {
 const { pathname } = req.nextUrl;
 if (pathname === '/login' || pathname === '/api/auth/login') return NextResponse.next();
 if (await verifyToken(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
 if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Not logged in' }, { status: 401 });
 const url = req.nextUrl.clone(); url.pathname = '/login'; url.search = '';
 return NextResponse.redirect(url);
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
