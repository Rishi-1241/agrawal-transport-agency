import { cookies } from 'next/headers';
import { COOKIE, verifyToken } from './session';
// Logged-in user id (from the signed cookie) or null.
export async function currentUser() { return verifyToken((await cookies()).get(COOKIE)?.value); }
