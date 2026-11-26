import 'server-only';
import { SignJWT, jwtVerify, importJWK, type JWK } from 'jose';
import { cookies } from 'next/headers';
import { serverEnv } from './env';

export const SESSION_COOKIE = 'ocw_session';
const SESSION_DAYS = 30;
const enc = (s: string) => new TextEncoder().encode(s);

export type Session = { participantId: string };

/** Login cookie: signed with SESSION_SECRET, httpOnly. It is NOT a Supabase token. */
export async function createSessionToken(participantId: string) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(participantId)
    .setAudience('ocw-session')
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(enc(serverEnv.sessionSecret));
}

export async function readSessionToken(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, enc(serverEnv.sessionSecret), { audience: 'ocw-session', algorithms: ['HS256'] });
    return payload.sub ? { participantId: payload.sub } : null;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return readSessionToken(store.get(SESSION_COOKIE)?.value);
}

export async function setSessionCookie(participantId: string) {
  const store = await cookies();
  store.set(SESSION_COOKIE, await createSessionToken(participantId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * Which key signs the Supabase-compatible tokens. Two supported setups (see README):
 *  - HS256 with a shared secret (the legacy JWT secret, or a shared-secret key you imported). Optional KID.
 *  - ES256/RS256 with a private JWK you generated (`supabase gen signing-key`) and imported. KID required.
 */
async function supabaseSigningKey() {
  const jwkText = process.env.SUPABASE_JWT_PRIVATE_JWK;
  if (jwkText) {
    const jwk = JSON.parse(jwkText) as JWK;
    const alg = jwk.alg ?? process.env.SUPABASE_JWT_ALG ?? 'ES256';
    const kid = process.env.SUPABASE_JWT_KID ?? jwk.kid;
    if (!kid) throw new Error('SUPABASE_JWT_KID is required when SUPABASE_JWT_PRIVATE_JWK is used.');
    return { key: await importJWK(jwk, alg), alg, kid };
  }
  return { key: enc(serverEnv.jwtSecret), alg: 'HS256', kid: process.env.SUPABASE_JWT_KID };
}

/**
 * A short-lived Supabase-compatible JWT for the logged-in participant. Row Level Security
 * reads `sub` through auth.uid(), so this is what makes the database enforce privacy.
 */
export async function mintSupabaseToken(participantId: string, ttlSeconds = 3600) {
  const { key, alg, kid } = await supabaseSigningKey();
  return new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg, typ: 'JWT', ...(kid ? { kid } : {}) })
    .setSubject(participantId)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key);
}
