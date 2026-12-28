import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  REFRESH_TOKEN_COOKIE,
  clearSessionCookies,
  signOutFromNhost,
} from '@/lib/auth';

export async function POST() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

  await signOutFromNhost(refreshToken);

  const response = NextResponse.json({ ok: true });
  clearSessionCookies(response);
  return response;
}
