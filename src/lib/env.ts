// Central, validated access to environment variables. Server-only values are only read in server code.
function need(name: string): string {
  const v = process.env[name]?.trim(); // pasted values often carry a stray space or newline
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example and README.md.`);
  return v;
}
export const publicEnv = {
  get supabaseUrl() { return need('NEXT_PUBLIC_SUPABASE_URL'); },
  get anonKey() { return need('NEXT_PUBLIC_SUPABASE_ANON_KEY'); },
};
export const serverEnv = {
  get serviceRoleKey() { return need('SUPABASE_SERVICE_ROLE_KEY'); },
  get jwtSecret() { return need('SUPABASE_JWT_SECRET'); },
  get sessionSecret() {
    const s = need('SESSION_SECRET');
    if (s.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters.');
    return s;
  },
};
