import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  PROFILE_COOKIE,
  REFRESH_TOKEN_COOKIE,
  REMEMBER_COOKIE,
  clearSessionCookies,
  parseProfileCookie,
  refreshNhostSession,
  setSessionCookies,
  signOutFromNhost,
  verifyAdminToken,
} from '@/lib/auth';

export async function POST() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

  if (!refreshToken) {
    const res = NextResponse.json(
      { error: 'No refresh token available.' },
      { status: 401 },
    );
    clearSessionCookies(res);
    return res;
  }

  const session = await refreshNhostSession(refreshToken);
  if (!session) {
    const res = NextResponse.json(
      { error: 'Session expired. Please sign in again.' },
      { status: 401 },
    );
    clearSessionCookies(res);
    return res;
  }

  const existingProfile = parseProfileCookie(
    cookieStore.get(PROFILE_COOKIE)?.value,
  );
  const verified = await verifyAdminToken(session.accessToken, {
    email: session.user?.email ?? existingProfile.email,
    name: session.user?.displayName ?? existingProfile.name,
  });

  if (!verified) {
    await signOutFromNhost(session.refreshToken ?? refreshToken);
    const res = NextResponse.json(
      { error: 'This account does not have administrator access.' },
      { status: 403 },
    );
    clearSessionCookies(res);
    return res;
  }

  const rememberMe = cookieStore.get(REMEMBER_COOKIE)?.value === '1';
  const response = NextResponse.json({
    user: {
      id: verified.userId,
      email: verified.email,
      name: verified.name,
      role: verified.role,
    },
  });

  setSessionCookies(response, session, rememberMe);
  return response;
}
