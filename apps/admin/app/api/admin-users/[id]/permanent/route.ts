import { NextResponse } from 'next/server';

const ADMIN_API_BASE_URL =
  process.env.NEXT_PUBLIC_ADMIN_API_URL || 'http://127.0.0.1:3001';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const adminKey = process.env.ADMIN_API_KEY || process.env.NHOST_ADMIN_SECRET;
  if (!adminKey) {
    return NextResponse.json(
      { error: 'Admin API key is not configured on server' },
      { status: 500 },
    );
  }

  const res = await fetch(
    `${ADMIN_API_BASE_URL}/admin-users/${encodeURIComponent(id)}/permanent`,
    {
      method: 'DELETE',
      headers: { 'x-admin-api-key': adminKey },
      cache: 'no-store',
    },
  );

  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
