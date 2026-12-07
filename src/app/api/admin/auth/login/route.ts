import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_SECONDS,
  createSessionToken,
  getAdminCredentials,
  isHttpsRequest,
  verifyAdminCredentials,
} from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const creds = getAdminCredentials();
    if (!creds) {
      return NextResponse.json(
        { error: 'Admin authentication is not configured on the server.' },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!id || !password) {
      return NextResponse.json(
        { error: 'Admin ID and password are required.' },
        { status: 400 }
      );
    }

    if (!verifyAdminCredentials(id, password)) {
      return NextResponse.json(
        { error: 'Invalid Admin ID or password.' },
        { status: 401 }
      );
    }

    const token = createSessionToken(creds.id);
    const response = NextResponse.json(
      { success: true },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );

    response.cookies.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: ADMIN_SESSION_TTL_SECONDS,
      secure: isHttpsRequest(request),
    });

    return response;
  } catch (error) {
    console.error('Admin login error:', error);
    return NextResponse.json(
      { error: 'Unable to process login request.' },
      { status: 500 }
    );
  }
}
