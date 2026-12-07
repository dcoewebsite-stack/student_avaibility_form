import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, isHttpsRequest } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const response = NextResponse.json(
    { success: true },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    }
  );

  response.cookies.set(ADMIN_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: isHttpsRequest(request),
  });

  return response;
}
