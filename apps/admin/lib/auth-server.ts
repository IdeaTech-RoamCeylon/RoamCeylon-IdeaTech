import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  PROFILE_COOKIE,
  type AdminSession,
  parseProfileCookie,
  verifyAdminToken,
} from './auth';

/**
 * Reads and cryptographically verifies the current admin session from cookies.
 * Safe to call inside Server Components and Route Handlers.
 */
export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!accessToken) return null;

  const profileHint = parseProfileCookie(
    cookieStore.get(PROFILE_COOKIE)?.value,
  );
  return verifyAdminToken(accessToken, profileHint);
}

/**
 * Guard helper for Next.js API Route Handlers.
 * Returns either `{ session }` or a ready-to-return 401 `{ response }`.
 */
export async function requireAdminApiSession(): Promise<
  { session: AdminSession; response?: never } | { session?: never; response: NextResponse }
> {
  const session = await getAdminSession();
  if (!session) {
    return {
      response: NextResponse.json(
        { error: 'Unauthorized: admin session required' },
        { status: 401 },
      ),
    };
  }
  return { session };
}
