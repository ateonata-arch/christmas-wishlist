// Run this AFTER setting up Supabase + .env.local:   npm run check:supabase
// It proves the three things that must be right for the app to be safe and live:
//   1. the server-minted login token is accepted by your Supabase project (the "who is logged in" link)
//   2. anonymous visitors get nothing from the database
//   3. Realtime works AND never tells a wishlist owner who reserved their gift
// It creates one throw-away wish, reserves and cancels it, then deletes it.
import { createClient } from '@supabase/supabase-js';
import { SignJWT, importJWK } from 'jose';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' }); dotenv.config();
const need = (k) => { if (!process.env[k]) { console.error(`Missing ${k} in .env.local`); process.exit(1); } return process.env[k]; };
const url = need('NEXT_PUBLIC_SUPABASE_URL'), anon = need('NEXT_PUBLIC_SUPABASE_ANON_KEY'), service = need('SUPABASE_SERVICE_ROLE_KEY');
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

async function mint(sub) {
  let key, alg = 'HS256', kid = process.env.SUPABASE_JWT_KID;
  if (process.env.SUPABASE_JWT_PRIVATE_JWK) { const jwk = JSON.parse(process.env.SUPABASE_JWT_PRIVATE_JWK); alg = jwk.alg ?? process.env.SUPABASE_JWT_ALG ?? 'ES256'; key = await importJWK(jwk, alg); kid = kid ?? jwk.kid; }
  else key = new TextEncoder().encode(need('SUPABASE_JWT_SECRET'));
  return new SignJWT({ role: 'authenticated' }).setProtectedHeader({ alg, typ: 'JWT', ...(kid ? { kid } : {}) }).setSubject(sub).setAudience('authenticated').setIssuedAt().setExpirationTime('10m').sign(key);
}
const as = async (sub) => { const t = await mint(sub); return { token: t, db: createClient(url, anon, { ...opts, accessToken: async () => t }) }; };

let failed = 0;
const ok = (c, m) => { console.log(c ? '  PASS' : '  FAIL', m); if (!c) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const admin = createClient(url, service, opts);
const { data: people, error: pe } = await admin.from('participants').select('id,name').order('sort_order');
if (pe || !people || people.length < 3) { console.error('Need at least 3 participants (run `npm run seed` first).', pe?.message ?? ''); process.exit(1); }
const [owner, reserver, observer] = people;
console.log(`Using ${owner.name} (owner), ${reserver.name} (reserver), ${observer.name} (observer)\n`);

console.log('1. Login token accepted by the database');
const O = await as(owner.id), R = await as(reserver.id), B = await as(observer.id);
const { data: st, error: se } = await O.db.from('item_status').select('status').limit(1);
ok(!se && Array.isArray(st), `token works for reading (RLS path)${se ? ' - ' + se.message : ''}`);
if (se) { console.error('\nThe token was rejected. Re-read README section "Connecting the login to Supabase" (JWT secret / key ID).'); process.exit(1); }

console.log('\n2. Anonymous visitors');
const anonDb = createClient(url, anon, opts);
const a1 = await anonDb.from('participants').select('id').limit(1);
const a2 = await anonDb.from('participant_secrets').select('*').limit(1);
ok(!!a1.error || (a1.data ?? []).length === 0, 'anon key alone cannot read participants');
ok(!!a2.error || (a2.data ?? []).length === 0, 'PIN hashes are unreadable to anon');
const o2 = await O.db.from('participant_secrets').select('*').limit(1);
ok(!!o2.error || (o2.data ?? []).length === 0, 'PIN hashes are unreadable to a logged-in participant');

console.log('\n3. Realtime and privacy');
const seen = { owner: [], observer: [] };
const listen = (who, c) => new Promise((resolve, reject) => {
  const ch = c.db.channel('check-' + who);
  for (const table of ['item_status', 'reservations']) ch.on('postgres_changes', { event: '*', schema: 'public', table }, (p) => seen[who].push(`${table}:${p.eventType}`));
  const t = setTimeout(() => reject(new Error('timed out waiting for SUBSCRIBED')), 10000);
  ch.subscribe((s) => { if (s === 'SUBSCRIBED') { clearTimeout(t); resolve(ch); } if (s === 'CHANNEL_ERROR') { clearTimeout(t); reject(new Error('CHANNEL_ERROR (is the realtime publication set up? is the token accepted?)')); } });
});
let chO, chB, itemId;
try {
  [chO, chB] = await Promise.all([listen('owner', O), listen('observer', B)]);
  ok(true, 'both browsers can subscribe with their tokens');
  const ins = await O.db.from('wishlist_items').insert({ owner_id: owner.id, item_name: '[check] temporary wish' }).select('id').single();
  ok(!ins.error, 'owner can add a wish (RLS insert)'); itemId = ins.data?.id;
  await sleep(3000);
  ok(seen.observer.includes('item_status:INSERT') || seen.observer.includes('item_status:UPDATE'), 'observer received a live update for the new wish');
  seen.owner.length = 0; seen.observer.length = 0;
  const r = await R.db.rpc('reserve_item', { p_item_id: itemId });
  ok(r.data?.ok === true, 'reserver can reserve it');
  const r2 = await B.db.rpc('reserve_item', { p_item_id: itemId });
  ok(r2.data?.ok === false && r2.data?.code === 'taken', 'a second reservation is refused ("taken")');
  await sleep(4000);
  ok(seen.owner.some((e) => e.startsWith('item_status:')), 'OWNER still gets the status change (reserved)');
  ok(!seen.owner.some((e) => e.startsWith('reservations:')), 'OWNER receives NO reservations event (identity stays secret)');
  ok(seen.observer.some((e) => e.startsWith('reservations:')), 'other participants DO get the reservation event');
  const ownerView = await O.db.from('reservations').select('*').eq('owner_id', owner.id);
  ok(!ownerView.error && (ownerView.data ?? []).length === 0, 'owner querying reservations directly gets zero rows');
  await R.db.rpc('cancel_reservation', { p_item_id: itemId });
} catch (e) { ok(false, 'realtime check: ' + e.message); }
finally {
  if (itemId) await O.db.from('wishlist_items').delete().eq('id', itemId);
  await Promise.allSettled([chO && O.db.removeChannel(chO), chB && B.db.removeChannel(chB)]);
}
console.log(failed ? `\n${failed} check(s) FAILED. See README troubleshooting.` : '\nAll good. Your Supabase project is wired up correctly.');
process.exit(failed ? 1 : 0);
