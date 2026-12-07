import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { extractReferralCode, isValidReferralFormat } from '@/lib/referral';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rawCode = searchParams.get('code') || '';
    const email = (searchParams.get('email') || '').trim().toLowerCase();

    const normalizedCode = extractReferralCode(rawCode);
    if (!normalizedCode) {
      return NextResponse.json({ valid: false, normalizedCode: '', reason: 'empty' });
    }

    if (!isValidReferralFormat(normalizedCode)) {
      return NextResponse.json({
        valid: false,
        normalizedCode,
        reason: 'Invalid referral code format. Expected DCOE-XXXXXX.',
      });
    }

    const prefix = normalizedCode.substring(5).toLowerCase();
    const res = await query(
      `SELECT id, LOWER(TRIM(email)) AS email
       FROM profiles
       WHERE substring(id::text, 1, 6) = $1
       ORDER BY created_at ASC
       LIMIT 1`,
      [prefix]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({
        valid: false,
        normalizedCode,
        reason: `Referral code "${normalizedCode}" was not found.`,
      });
    }

    if (email && res.rows[0].email === email) {
      return NextResponse.json({
        valid: false,
        normalizedCode,
        reason: 'You cannot use your own referral code.',
      });
    }

    return NextResponse.json({
      valid: true,
      normalizedCode,
      bonusPoints: 25,
      referrerBonusPoints: 25,
    });
  } catch (error: any) {
    console.error('Referral validation error:', error);
    return NextResponse.json(
      { valid: false, error: error.message || 'Unable to validate referral code.' },
      { status: 500 }
    );
  }
}
