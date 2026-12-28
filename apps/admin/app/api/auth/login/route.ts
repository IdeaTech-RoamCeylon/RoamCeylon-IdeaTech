import { NextResponse } from 'next/server';
import {
  clearSessionCookies,
  setSessionCookies,
  signInWithNhost,
  signOutFromNhost,
  verifyAdminToken,
} from '@/lib/auth';

export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown; rememberMe?: unknown };
  try {
    body = (await request.json()) as {
      email?: unknown;
      password?: unknown;
      rememberMe?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body.' },
      { status: 400 },
    );
  }

  const email =
    typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const rememberMe = Boolean(body.rememberMe);

  if (!email || !password) {
    return NextResponse.json(
      { error: 'Email and password are required.' },
      { status: 400 },
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { error: 'Please enter a valid email address.' },
      { status: 400 },
    );
  }

  let authResult;
  try {
    authResult = await signInWithNhost(email, password);
  } catch (err) {
    const message =
      err instanceof Error && err.message.includes('not configured')
        ? 'Authentication service is not configured on the server.'
        : 'Unable to reach authentication service. Please try again.';
    return NextResponse.json({ error: message }, { status: 502 });
  }

  if (!authResult.ok || !authResult.session) {
    const rawError = `${authResult.error ?? ''} ${authResult.message ?? ''}`.toLowerCase();

    if (rawError.includes('unverified') || rawError.includes('not verified')) {
      return NextResponse.json(
        { error: 'Please verify your email address before signing in.' },
        { status: 403 },
      );
    }

    if (authResult.status === 429 || rawError.includes('too many')) {
      return NextResponse.json(
        { error: 'Too many sign-in attempts. Please wait and try again.' },
        { status: 429 },
      );
    }

    if (authResult.status >= 500) {
      return NextResponse.json(
        { error: 'Authentication service error. Please try again.' },
        { status: 502 },
      );
    }

    return NextResponse.json(
      { error: 'Invalid email or password.' },
      { status: 401 },
    );
  }

  const { session } = authResult;

  // Cryptographically verify the issued Nhost JWT and enforce admin role.
  const verified = await verifyAdminToken(session.accessToken, {
    email: session.user?.email ?? email,
    name: session.user?.displayName ?? null,
  });

  if (!verified) {
    // Revoke the non-admin refresh token so no session lingers on Nhost.
    await signOutFromNhost(session.refreshToken);
    const res = NextResponse.json(
      { error: 'This account does not have administrator access.' },
      { status: 403 },
    );
    clearSessionCookies(res);
    return res;
  }

  const response = NextResponse.json({
    user: {
      id: verified.userId,
      email: verified.email ?? email,
      name: verified.name,
      role: verified.role,
    },
  });

  setSessionCookies(
    response,
    {
      ...session,
      user: {
        id: verified.userId,
        email: verified.email ?? email,
        displayName: verified.name,
      },
    },
    rememberMe,
  );

  return response;
}
