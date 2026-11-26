// Database acceptance tests. Spins up a throwaway embedded Postgres, applies the real
// migrations on top of a minimal stub of Supabase's roles/auth schema, then attacks it.
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const dir = path.join(os.tmpdir(), 'ocw-pg-' + process.pid);
const PORT = 54329;
const server = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'pw', port: PORT, persistent: false });

const results = [];
let failed = 0;
async function test(name, fn) {
  try { await fn(); results.push(['PASS', name]); console.log('  PASS', name); }
  catch (e) { failed++; results.push(['FAIL', name]); console.log('  FAIL', name, '\n      ', e.message); }
}

const conn = (db) => ({ host: 'localhost', port: PORT, user: 'postgres', password: 'pw', database: db });

// run `fn(client)` as a given Supabase-style role/user inside a transaction
async function as(pool, role, userId, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`set local role ${role}`);
    if (userId) await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId, role })]);
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; }
  finally { c.release(); }
}
const rejects = async (p, re) => { try { await p; } catch (e) { if (re) assert.match(e.message, re); return; } assert.fail('expected an error ' + (re || '')); };

try {
  await server.initialise(); await server.start(); await server.createDatabase('ocw');
  const admin = new pg.Pool({ ...conn('ocw'), max: 30 });

  await admin.query(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
    create schema extensions; create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create publication supabase_realtime;
    grant usage on schema public, auth, extensions to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;`);
  for (const f of fs.readdirSync(path.join(root, 'supabase/migrations')).sort()) {
    await admin.query(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));
  }
  console.log('Migrations applied.\n');

  const names = ['Chris', 'Bella', 'Mia', 'Noah', 'Olivia', 'Ethan', 'Grace', 'Lucas', 'Hannah'];
  const pins  = ['1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999'];
  const ids = {};
  for (let i = 0; i < 9; i++) {
    ids[names[i]] = (await admin.query('select public.admin_upsert_participant($1,$2,$3) id', [names[i], pins[i], i])).rows[0].id;
  }
  const [chris, bella, mia] = [ids.Chris, ids.Bella, ids.Mia];
  const svc = (fn) => as(admin, 'service_role', null, fn);

  console.log('Authentication');
  await test('1. all 9 participants can log in with their own PIN', async () => {
    for (let i = 0; i < 9; i++) {
      const r = await svc((c) => c.query('select public.attempt_login($1,$2,$3) r', [ids[names[i]], pins[i], '10.0.0.1']));
      assert.equal(r.rows[0].r.ok, true, names[i]);
    }
  });
  await test('stored PINs are bcrypt hashes, never plaintext', async () => {
    const r = await admin.query('select pin_hash from participant_secrets');
    assert.equal(r.rowCount, 9);
    for (const row of r.rows) assert.match(row.pin_hash, /^\$2[aby]\$10\$/);
  });
  await test('2. wrong PIN is rejected; 5 wrong PINs lock the account; correct PIN is refused while locked', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await svc((c) => c.query('select public.attempt_login($1,$2,$3) r', [ids.Grace, '0000', '10.0.0.2']));
      assert.equal(r.rows[0].r.ok, false);
      assert.equal(r.rows[0].r.code, 'bad_pin');
    }
    const locked = await svc((c) => c.query('select public.attempt_login($1,$2,$3) r', [ids.Grace, '7777', '10.0.0.3']));
    assert.equal(locked.rows[0].r.code, 'locked');
    assert.ok(locked.rows[0].r.retry_after > 0 && locked.rows[0].r.retry_after <= 900);
  });
  await test('parallel PIN guesses cannot bypass the counter', async () => {
    await Promise.all(Array.from({ length: 12 }, () => svc((c) => c.query('select public.attempt_login($1,$2,$3) r', [ids.Hannah, '0001', '10.0.0.4']))));
    const n = (await admin.query(`select count(*)::int n from login_attempts where participant_id=$1 and not succeeded`, [ids.Hannah])).rows[0].n;
    assert.equal(n, 5);
  });
  await test('one IP guessing across people gets locked after 20 failures', async () => {
    for (let i = 0; i < 20; i++) await svc((c) => c.query('select public.attempt_login($1,$2,$3)', [ids[names[i % 4]], '0000', '10.9.9.9']));
    const r = await svc((c) => c.query('select public.attempt_login($1,$2,$3) r', [ids.Chris, '1111', '10.9.9.9']));
    assert.equal(r.rows[0].r.code, 'locked');
  });
  await test('clients cannot read PINs or call login/admin functions', async () => {
    const attempts = [
      ['authenticated', chris, 'select * from participant_secrets'],
      ['authenticated', chris, 'select * from login_attempts'],
      ['authenticated', chris, `select public.attempt_login('${chris}','1111',null)`],
      ['authenticated', chris, `select public.admin_upsert_participant('X','1234',1)`],
      ['anon', null, 'select * from participants'],
      ['anon', null, 'select * from wishlist_items'],
      ['anon', null, 'select * from reservations'],
      ['anon', null, 'select * from item_status'],
      ['anon', null, 'select * from app_settings'],
      ['anon', null, `select public.reserve_item(gen_random_uuid())`],
    ];
    for (const [role, uid, sql] of attempts) {
      await rejects(as(admin, role, uid, (c) => c.query(sql)), /permission denied/).catch((e) => { throw new Error(`${role}: ${sql} -> ${e.message}`); });
    }
  });

  console.log('\nWishlists');
  const addItem = (uid, name, extra = {}) => as(admin, 'authenticated', uid, (c) =>
    c.query(`insert into wishlist_items (owner_id,item_name,product_url,image_url,description,estimated_price,priority)
             values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [uid, name, extra.url ?? null, extra.img ?? null, extra.desc ?? null, extra.price ?? null, extra.priority ?? null]).then((r) => r.rows[0].id));
  const status = (uid, item) => as(admin, 'authenticated', uid, (c) => c.query('select status from item_status where item_id=$1', [item]).then((r) => r.rows[0]?.status));

  let chrisItems = [];
  await test('5. participants can add items with every field', async () => {
    chrisItems.push(await addItem(chris, 'Cozy blanket', { url: 'https://shop.example/blanket', img: 'https://img.example/b.jpg', desc: 'Grey, wool', price: 150000, priority: 'must_have' }));
    for (const n of ['Tea set', 'Candle', 'Book', 'Mug']) chrisItems.push(await addItem(chris, n));
    assert.equal(chrisItems.length, 5);
    assert.equal(await status(bella, chrisItems[0]), 'available');
  });
  await test('3. a participant cannot create, edit or delete another person\'s items', async () => {
    await rejects(addItem(bella, 'x').then(() => as(admin, 'authenticated', bella, (c) => c.query(`insert into wishlist_items (owner_id,item_name) values ($1,'forged')`, [chris]))), /row-level security/);
    const u = await as(admin, 'authenticated', bella, (c) => c.query(`update wishlist_items set item_name='hacked' where id=$1`, [chrisItems[0]]));
    assert.equal(u.rowCount, 0);
    const d = await as(admin, 'authenticated', bella, (c) => c.query(`delete from wishlist_items where id=$1`, [chrisItems[0]]));
    assert.equal(d.rowCount, 0);
    await rejects(as(admin, 'authenticated', chris, (c) => c.query(`update wishlist_items set owner_id=$1 where id=$2`, [bella, chrisItems[0]])), /row-level security|cannot be changed/);
  });
  await test('4. participants can browse all wishlists', async () => {
    const r = await as(admin, 'authenticated', bella, (c) => c.query('select count(*)::int n from wishlist_items'));
    assert.ok(r.rows[0].n >= 5);
    const p = await as(admin, 'authenticated', bella, (c) => c.query('select count(*)::int n from participants'));
    assert.equal(p.rows[0].n, 9);
  });
  await test('6. owner can edit own items', async () => {
    const u = await as(admin, 'authenticated', chris, (c) => c.query(`update wishlist_items set description='Updated', estimated_price=175000, priority='would_love' where id=$1`, [chrisItems[0]]));
    assert.equal(u.rowCount, 1);
  });
  await test('input constraints reject bad URLs, javascript: links and negative prices', async () => {
    await rejects(addItem(chris, 'bad', { url: 'javascript:alert(1)' }), /product_url_ok/);
    await rejects(addItem(chris, 'bad', { img: 'ftp://x/y.png' }), /image_url_ok/);
    await rejects(addItem(chris, 'bad', { price: -5 }), /price_range/);
    await rejects(addItem(chris, '   '), /item_name_len/);
  });

  console.log('\nReservations');
  const rpc = (uid, fn, item) => as(admin, 'authenticated', uid, (c) => c.query(`select public.${fn}($1) r`, [item]).then((r) => r.rows[0].r));
  const [i0, i1, i2, i3, i4] = chrisItems;

  await test('7-8. a participant can reserve an available item; others then cannot', async () => {
    assert.deepEqual((await rpc(bella, 'reserve_item', i0)).ok, true);
    const again = await rpc(mia, 'reserve_item', i0);
    assert.equal(again.ok, false); assert.equal(again.code, 'taken');
    assert.equal((await rpc(bella, 'reserve_item', i0)).code, 'taken');
    assert.equal((await rpc(chris, 'reserve_item', i1)).code, 'own_item');
    assert.equal(await status(mia, i0), 'reserved');
  });
  await test('15. the wishlist owner sees the status but NEVER the reserver (rows, columns, joins, counts)', async () => {
    assert.equal(await status(chris, i0), 'reserved');
    const q = (sql) => as(admin, 'authenticated', chris, (c) => c.query(sql));
    assert.equal((await q('select * from reservations')).rowCount, 0);
    assert.equal((await q(`select * from reservations where item_id='${i0}'`)).rowCount, 0);
    assert.equal((await q(`select count(*)::int n from reservations`)).rows[0].n, 0);
    assert.equal((await q(`select i.id, r.reserver_id from wishlist_items i join reservations r on r.item_id=i.id`)).rowCount, 0);
    const cols = await q(`select * from item_status where item_id='${i0}'`);
    assert.deepEqual(Object.keys(cols.rows[0]).sort(), ['item_id', 'owner_id', 'status', 'updated_at']);
    assert.ok(!JSON.stringify(cols.rows).includes(bella));
    const all = await q(`select to_jsonb(i) j from wishlist_items i where owner_id='${chris}'`);
    assert.ok(all.rowCount >= 5 && !JSON.stringify(all.rows).includes(bella));
  });
  await test('16-17. other participants see the reserver; the reserver sees their own reservation', async () => {
    const m = await as(admin, 'authenticated', mia, (c) => c.query(`select reserver_id, status from reservations where item_id=$1`, [i0]));
    assert.equal(m.rows[0].reserver_id, bella); assert.equal(m.rows[0].status, 'reserved');
    const b = await as(admin, 'authenticated', bella, (c) => c.query(`select count(*)::int n from reservations where reserver_id=$1`, [bella]));
    assert.equal(b.rows[0].n, 1);
  });
  await test('nobody can manage someone else\'s reservation (confirm / cancel / direct writes)', async () => {
    assert.equal((await rpc(mia, 'confirm_purchase', i0)).code, 'not_yours');
    assert.equal((await rpc(mia, 'cancel_reservation', i0)).code, 'not_yours');
    assert.equal((await rpc(chris, 'confirm_purchase', i0)).code, 'not_yours');
    assert.equal((await rpc(chris, 'cancel_reservation', i0)).code, 'not_yours');
    await rejects(as(admin, 'authenticated', mia, (c) => c.query(`update reservations set reserver_id=$1 where item_id=$2`, [mia, i0])), /permission denied/);
    await rejects(as(admin, 'authenticated', mia, (c) => c.query(`delete from reservations where item_id=$1`, [i0])), /permission denied/);
    await rejects(as(admin, 'authenticated', mia, (c) => c.query(`insert into reservations (item_id,owner_id,reserver_id) values ($1,$2,$3)`, [i2, chris, mia])), /permission denied/);
    await rejects(as(admin, 'authenticated', mia, (c) => c.query(`update item_status set status='available' where item_id=$1`, [i0])), /permission denied/);
    assert.equal(await status(mia, i0), 'reserved');
  });
  await test('13. a participant can reserve multiple items, including several on one wishlist', async () => {
    assert.equal((await rpc(bella, 'reserve_item', i2)).ok, true);
    assert.equal((await rpc(bella, 'reserve_item', i3)).ok, true);
    const mi = await addItem(mia, 'Scarf');
    assert.equal((await rpc(bella, 'reserve_item', mi)).ok, true);
  });
  await test('10-11. reserver can cancel; the item is available to everyone again', async () => {
    assert.equal((await rpc(bella, 'cancel_reservation', i3)).ok, true);
    assert.equal(await status(chris, i3), 'available');
    assert.equal((await rpc(mia, 'reserve_item', i3)).ok, true);
    assert.equal(await status(chris, i3), 'reserved');
  });
  await test('9, 12. reserver confirms purchase; purchased items stay unavailable and cannot be cancelled', async () => {
    assert.equal((await rpc(bella, 'confirm_purchase', i0)).ok, true);
    assert.equal(await status(chris, i0), 'purchased');
    assert.equal((await rpc(bella, 'cancel_reservation', i0)).code, 'already_purchased');
    assert.equal((await rpc(bella, 'confirm_purchase', i0)).code, 'already_purchased');
    assert.equal((await rpc(bella, 'reserve_item', i0)).code, 'taken');
    assert.equal((await rpc(mia, 'reserve_item', i0)).code, 'taken');
    const row = await admin.query(`select reserver_id, purchased_at from reservations where item_id=$1 and status='purchased'`, [i0]);
    assert.equal(row.rows[0].reserver_id, bella); assert.ok(row.rows[0].purchased_at);
    await rejects(admin.query(`update reservations set status='reserved', purchased_at=null where item_id=$1`, [i0]), /can no longer change/);
  });
  await test('14. simultaneous reservations never double-book (30 rounds x 8 racers)', async () => {
    const racers = [bella, mia, ids.Noah, ids.Olivia, ids.Ethan, ids.Grace, ids.Lucas, ids.Hannah];
    for (let round = 0; round < 30; round++) {
      const item = await addItem(chris, `Race ${round}`);
      const res = await Promise.all(racers.map((u) => rpc(u, 'reserve_item', item)));
      assert.equal(res.filter((r) => r.ok).length, 1, `round ${round}`);
      assert.equal(res.filter((r) => r.code === 'taken').length, 7);
      const n = (await admin.query(`select count(*)::int n from reservations where item_id=$1 and status in ('reserved','purchased')`, [item])).rows[0].n;
      assert.equal(n, 1);
    }
  });
  await test('race between confirm and cancel by the same reserver ends in exactly one final state', async () => {
    const item = await addItem(chris, 'Confirm vs cancel');
    await rpc(bella, 'reserve_item', item);
    const [a, b] = await Promise.all([rpc(bella, 'confirm_purchase', item), rpc(bella, 'cancel_reservation', item)]);
    assert.equal([a, b].filter((r) => r.ok).length, 1);
    const st = await status(chris, item);
    assert.ok(['purchased', 'available'].includes(st));
  });
  await test('owner can delete an unclaimed item but not a reserved/purchased one', async () => {
    const mine = await addItem(chris, 'Delete me');
    const d1 = await as(admin, 'authenticated', chris, (c) => c.query(`delete from wishlist_items where id=$1`, [mine]));
    assert.equal(d1.rowCount, 1);
    const d2 = await as(admin, 'authenticated', chris, (c) => c.query(`delete from wishlist_items where id=$1`, [i0]));
    assert.equal(d2.rowCount, 0);
    const d3 = await as(admin, 'authenticated', chris, (c) => c.query(`delete from wishlist_items where id=$1`, [i2]));
    assert.equal(d3.rowCount, 0);
  });
  await test('deleting an item keeps cancelled history without a DELETE event reaching the owner', async () => {
    const item = await addItem(chris, 'Reserve then cancel then delete');
    await rpc(bella, 'reserve_item', item); await rpc(bella, 'cancel_reservation', item);
    const d = await as(admin, 'authenticated', chris, (c) => c.query(`delete from wishlist_items where id=$1`, [item]));
    assert.equal(d.rowCount, 1);
    const h = await admin.query(`select item_id, status from reservations where reserver_id=$1 and status='cancelled' and item_id is null`, [bella]);
    assert.ok(h.rowCount >= 1);
  });
  await test('22. realtime config: tables published, reservations keeps default replica identity (no old-row leak)', async () => {
    const pub = await admin.query(`select tablename from pg_publication_tables where pubname='supabase_realtime' order by 1`);
    assert.deepEqual(pub.rows.map((r) => r.tablename), ['item_status', 'reservations', 'wishlist_items']);
    const ri = await admin.query(`select relname, relreplident from pg_class where relname in ('reservations','item_status','wishlist_items')`);
    for (const r of ri.rows) assert.equal(r.relreplident, 'd', r.relname);
    // Realtime delivers a row only if the subscriber's RLS lets them SELECT it. Prove the owner can't:
    const leak = await as(admin, 'authenticated', chris, (c) => c.query(`select count(*)::int n from reservations where owner_id = $1`, [chris]));
    assert.equal(leak.rows[0].n, 0);
    const real = (await admin.query(`select count(*)::int n from reservations where owner_id = $1`, [chris])).rows[0].n;
    assert.ok(real > 0, 'test would be vacuous without real reservations on chris items');
  });
  await test('21. direct table APIs cannot bypass the rules (no policy -> no write, anon -> nothing)', async () => {
    const pol = await admin.query(`select tablename, cmd from pg_policies where schemaname='public' and tablename in ('reservations','item_status','participants','app_settings') order by 1,2`);
    for (const p of pol.rows) assert.equal(p.cmd, 'SELECT', `${p.tablename} has a ${p.cmd} policy`);
    await rejects(as(admin, 'authenticated', chris, (c) => c.query(`update app_settings set value='x'`)), /permission denied/);
    await rejects(as(admin, 'authenticated', chris, (c) => c.query(`update participants set name='x'`)), /permission denied/);
  });
  await test('19. data persists across connections / sessions (committed state survives a new pool)', async () => {
    const fresh = new pg.Pool({ ...conn('ocw'), max: 2 });
    const n = (await fresh.query('select count(*)::int n from wishlist_items')).rows[0].n;
    await fresh.end();
    assert.ok(n > 30);
  });

  await admin.end();
} catch (e) {
  console.error('HARNESS ERROR', e); failed++;
} finally {
  await server.stop().catch(() => {});
  fs.rmSync(dir, { recursive: true, force: true });
}
const pass = results.filter((r) => r[0] === 'PASS').length;
console.log(`\n${pass}/${results.length} passed${failed ? `, ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
