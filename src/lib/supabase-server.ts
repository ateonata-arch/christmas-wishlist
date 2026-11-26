import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { publicEnv, serverEnv } from './env';
import { getSession, mintSupabaseToken } from './session';

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } } as const;

/** Privileged client. Used ONLY for login checks, seeding and file uploads. Never for reading wishlist data. */
export function adminClient(): SupabaseClient {
  return createClient(publicEnv.supabaseUrl, serverEnv.serviceRoleKey, opts);
}

/** Client that acts AS the logged-in participant: every query is subject to Row Level Security. */
export async function userClient(participantId: string): Promise<SupabaseClient> {
  const token = await mintSupabaseToken(participantId, 300);
  return createClient(publicEnv.supabaseUrl, publicEnv.anonKey, {
    ...opts,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export async function requireUser() {
  const session = await getSession();
  if (!session) return null;
  return { me: session.participantId, db: await userClient(session.participantId) };
}
