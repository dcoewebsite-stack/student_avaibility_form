import crypto from 'crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

export const ADMIN_SESSION_COOKIE = 'dcoe_admin_session';
export const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

interface AdminCredentials {
  id: string;
  password: string;
}

interface SessionPayload {
  sub: string;
  exp: number;
}

function readEnvValue(key: string): string {
  let val = (process.env[key] || '').trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

/**
 * Resolve configured admin credentials from environment variables.
 */
export function getAdminCredentials(): AdminCredentials | null {
  const id = readEnvValue('ADMIN_ID');
  const password = readEnvValue('ADMIN_PASSWORD');
  if (!id || !password) {
    return null;
  }
  return { id, password };
}

function getSessionSecret(creds: AdminCredentials): Buffer {
  const configured = readEnvValue('ADMIN_AUTH_SECRET');
  if (configured) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  // Deterministic fallback across serverless cold starts when ADMIN_AUTH_SECRET is omitted.
  return crypto
    .createHmac('sha256', 'dcoe-admin-session-key-v1')
    .update(`${creds.id}\0${creds.password}\0${readEnvValue('DATABASE_URL')}`)
    .digest();
}

function safeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Constant-time check of user-supplied ID and password against configured admin credentials.
 */
export function verifyAdminCredentials(id: string, password: string): boolean {
  const creds = getAdminCredentials();
  if (!creds) return false;
  const idMatches = safeEqual(id, creds.id);
  const passwordMatches = safeEqual(password, creds.password);
  return idMatches && passwordMatches;
}

/**
 * Create an HMAC-SHA256 signed session token for the authenticated admin ID.
 */
export function createSessionToken(adminId: string): string {
  const creds = getAdminCredentials();
  if (!creds) {
    throw new Error('Admin credentials are not configured.');
  }
  const payload: SessionPayload = {
    sub: adminId,
    exp: Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', getSessionSecret(creds))
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

/**
 * Verify a signed session token's signature, expiry, and admin subject.
 */
export function verifySessionToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const creds = getAdminCredentials();
  if (!creds) return false;

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return false;
  }

  const [payloadB64, sigB64] = parts;
  const expectedSigB64 = crypto
    .createHmac('sha256', getSessionSecret(creds))
    .update(payloadB64)
    .digest('base64url');

  if (!safeEqual(sigB64, expectedSigB64)) {
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;

    if (typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
      return false;
    }
    if (Date.now() >= parsed.exp) {
      return false;
    }
    return safeEqual(parsed.sub, creds.id);
  } catch {
    return false;
  }
}

/**
 * Check session cookie inside a Next.js Server Component.
 */
export function isAdminSessionActive(): boolean {
  const cookieStore = cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

/**
 * Check whether an incoming API request carries a valid session cookie or Basic Auth header.
 */
export function isAdminRequestAuthenticated(request: NextRequest): boolean {
  const sessionToken = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  if (verifySessionToken(sessionToken)) {
    return true;
  }

  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('basic ')) {
    const encoded = authHeader.slice(6).trim();
    try {
      const decoded = Buffer.from(encoded, 'base64').toString('utf8');
      const sepIdx = decoded.indexOf(':');
      if (sepIdx !== -1) {
        const id = decoded.slice(0, sepIdx);
        const password = decoded.slice(sepIdx + 1);
        return verifyAdminCredentials(id, password);
      }
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Determine whether cookies should carry the Secure flag based on request protocol.
 */
export function isHttpsRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers.get('x-forwarded-proto');
  if (forwardedProto) {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return request.nextUrl.protocol === 'https:';
}

/**
 * Standard 401 JSON response for unauthenticated admin API requests.
 */
export function unauthorizedAdminResponse() {
  return NextResponse.json(
    { error: 'Unauthorized. Please sign in to the admin panel.' },
    {
      status: 401,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
