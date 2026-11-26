import { NextResponse } from 'next/server';
import { getSession, mintSupabaseToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

// Gives the logged-in browser a short-lived token so Supabase Realtime can apply the same
// Row Level Security as everything else. The token identifies *them* only.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 });
  const ttl = 3600;
  return NextResponse.json(
    { token: await mintSupabaseToken(session.participantId, ttl), expiresIn: ttl },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
