// End-to-end test of the REAL app in headless Chrome:
//   embedded Postgres (our migrations) + PostgREST (same JWT/RLS path Supabase uses) + `next start`.
// Not covered here (needs a real Supabase project): Realtime websockets and real Storage.
// Needs: POSTGREST_BIN (path to a PostgREST binary), CHROME_BIN (default /usr/bin/google-chrome), and a built app (npm run build).
// The script only stops the processes it started itself.
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import puppeteer from 'puppeteer-core';
import { SignJWT } from 'jose';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const PGRST = process.env.POSTGREST_BIN || '/tmp/pgrst/postgrest';
const CHROME = process.env.CHROME_BIN || '/usr/bin/google-chrome';
const JWT_SECRET = 'e2e-jwt-secret-e2e-jwt-secret-e2e-jwt-secret';
const ports = { pg: 54330, rest: 3010, proxy: 3011, app: 3020 };
const enc = (s) => new TextEncoder().encode(s);
const sign = (role) => new SignJWT({ role }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1d').sign(enc(JWT_SECRET));

const procs = []; let failed = 0; let passed = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function test(name, fn) { try { await fn(); passed++; console.log('  PASS', name); } catch (e) { failed++; console.log('  FAIL', name, '\n      ', e.message.split('\n')[0]); } }
async function waitFor(fn, what, ms = 15000) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch { /* retry */ } if (Date.now() - t > ms) throw new Error('timeout waiting for ' + what); await sleep(100); } }

const dir = path.join(os.tmpdir(), 'ocw-e2e-' + process.pid);
const server = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'pw', port: ports.pg, persistent: false });
let browser; let gw;
try {
  await server.initialise(); await server.start(); await server.createDatabase('ocw');
  const admin = new pg.Pool({ host: 'localhost', port: ports.pg, user: 'postgres', password: 'pw', database: 'ocw', max: 5 });
  await admin.query(fs.readFileSync(path.join(root, 'tests/shared/supabase-stub.sql'), 'utf8'));
  for (const f of fs.readdirSync(path.join(root, 'supabase/migrations')).sort()) await admin.query(fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8'));
  const names = ['Chris', 'Bella', 'Mia', 'Noah', 'Olivia', 'Ethan', 'Grace', 'Lucas', 'Hannah'];
  const ids = {};
  for (const [i, n] of names.entries()) ids[n] = (await admin.query('select public.admin_upsert_participant($1,$2,$3) id', [n, String(i + 1).repeat(4), i])).rows[0].id;
  await admin.query(`update app_settings set value = to_char(current_date + 29, 'YYYY-MM-DD') where key='event_date'`);

  const rest = spawn(PGRST, [], { env: { ...process.env, PGRST_DB_URI: `postgres://authenticator:pw@localhost:${ports.pg}/ocw`, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: JWT_SECRET, PGRST_SERVER_PORT: String(ports.rest), PGRST_LOG_LEVEL: 'error' }, stdio: 'ignore' });
  procs.push(rest);
  // tiny gateway shaped like Supabase: /rest/v1/* -> PostgREST, POST /storage/v1/object/* -> stub
  gw = http.createServer((req, res) => {
    if (req.url.startsWith('/rest/v1/')) {
      const up = http.request({ host: '127.0.0.1', port: ports.rest, path: req.url.slice('/rest/v1'.length), method: req.method, headers: { ...req.headers, host: '127.0.0.1' } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      up.on('error', () => { res.writeHead(502); res.end(); }); req.pipe(up);
    } else if (req.url.startsWith('/storage/v1/object/') && req.method === 'POST') { req.resume(); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"Key":"ok"}'); }
    else { res.writeHead(404); res.end('{}'); }
  }).listen(ports.proxy);
  await waitFor(async () => (await fetch(`http://localhost:${ports.proxy}/rest/v1/`, { headers: { apikey: 'x' } })).status < 500, 'PostgREST');

  const env = { ...process.env, NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${ports.proxy}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: await sign('anon'), SUPABASE_SERVICE_ROLE_KEY: await sign('service_role'), SUPABASE_JWT_SECRET: JWT_SECRET, SESSION_SECRET: 'e2e-session-secret-e2e-session-secret-1234' };
  delete env.UI_PREVIEW;
  const app = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start', '-p', String(ports.app)], { cwd: root, env, stdio: 'ignore' });
  procs.push(app);
  const base = `http://localhost:${ports.app}`;
  await waitFor(async () => (await fetch(base + '/login')).status === 200, 'Next app', 30000);
  console.log('Stack is up.\n');

  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  const open = async () => { const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: 1280, height: 1000 }); page.setDefaultTimeout(15000); return page; };
  const txt = (page) => page.evaluate(() => document.body.innerText);
  const clickText = async (page, text, scope = 'button, a, label') => {
    const ok = await page.evaluate((text, scope) => { const el = [...document.querySelectorAll(scope)].find((e) => e.textContent.trim() === text && e.offsetParent !== null); if (el) { el.click(); return true; } return false; }, text, scope);
    if (!ok) throw new Error(`no visible "${text}"`);
  };
  const login = async (name, pin) => {
    const page = await open();
    await page.goto(base + '/login'); await clickText(page, name, 'button'); await page.type('#pin', pin);
    await page.waitForFunction(() => location.pathname === '/' && document.querySelectorAll('.hang').length > 0);
    return page;
  };
  const gotoList = async (page, who) => { await page.goto(`${base}/wishlist/${ids[who]}`); await page.waitForSelector('h1'); };
  const cardAction = (page, itemName, label) => page.evaluate((itemName, label) => { const a = [...document.querySelectorAll('article')].find((x) => x.getAttribute('aria-label') === itemName); const b = a && [...a.querySelectorAll('button')].find((x) => x.textContent.trim() === label); if (!b) return false; b.click(); return true; }, itemName, label);
  const confirm = async (page, label) => { await page.waitForSelector('dialog[open]'); await page.evaluate((label) => [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === label).click(), label); };

  console.log('Login & home');
  const chris = await login('Chris', '1111');
  await test('1. login with name + PIN opens the home page: heading, countdown, nine ornaments, activity', async () => {
    const t = await txt(chris);
    assert.match(t, /Our Christmas Wishlist/); assert.match(t, /29\s*days until Christmas/i);
    assert.equal(await chris.$$eval('.hang', (e) => e.length), 9);
    assert.match(t, /Available/); assert.match(t, /Log out/i);
  });
  await test('2. wrong PIN rejected with a friendly message; repeated guessing gets a temporary lock', async () => {
    const p = await open(); await p.goto(base + '/login'); await clickText(p, 'Hannah', 'button');
    await p.type('#pin', '0000'); await waitFor(async () => /match/.test(await txt(p)), 'wrong pin message');
    for (let i = 0; i < 4; i++) { await p.type('#pin', '0000'); await sleep(700); }
    await waitFor(async () => /Too many tries/.test(await txt(p)), 'lock message', 8000);
    await p.type('#pin', '9999'); await sleep(900);
    assert.doesNotMatch(p.url(), /wishlist/); assert.match(await txt(p), /Too many tries/);
    await p.browserContext().close();
  });
  await test('unauthenticated visitors are sent to the login page; APIs refuse them', async () => {
    const r = await fetch(base + '/', { redirect: 'manual' }); assert.ok([302, 307, 308].includes(r.status)); assert.match(r.headers.get('location'), /\/login/);
    assert.equal((await fetch(base + '/api/realtime-token')).status, 401);
    assert.equal((await fetch(base + '/api/upload', { method: 'POST' })).status, 401);
    assert.equal((await fetch(base + `/wishlist/${ids.Chris}`, { redirect: 'manual' })).status >= 300, true);
  });

  console.log('\nWishlists');
  await gotoList(chris, 'Chris');
  const addWish = async (page, name, price, priorityLabel, extra = {}) => {
    await clickText(page, '+ Add a wish'); await page.waitForSelector('dialog[open] #f-name');
    await page.type('#f-name', name); if (extra.link) await page.type('#f-link', extra.link); if (extra.desc) await page.type('#f-desc', extra.desc);
    if (price) await page.type('#f-price', price); if (priorityLabel) await clickText(page, priorityLabel, 'dialog[open] label');
    await clickText(page, 'Add to my wishlist', 'dialog[open] button');
    await waitFor(async () => (await txt(page)).includes(name) && !(await page.$('dialog[open]')), 'item to appear');
  };
  await test('5. owner adds wishes with name, link, description, price and priority; price shows as Rp150.000', async () => {
    await addWish(chris, 'Cozy blanket', '150000', 'Must Have', { link: 'example.com/blanket', desc: 'Soft grey wool' });
    await addWish(chris, 'Tea set', '90000', 'Would Love');
    await addWish(chris, 'Race item', '', '');
    const t = await txt(chris);
    assert.match(t, /Rp150\.000/); assert.match(t, /Must Have/); assert.match(t, /Soft grey wool/);
    const href = await chris.$eval('article[aria-label="Cozy blanket"] a[href^="https://example.com"]', (a) => [a.href, a.rel, a.target]);
    assert.deepEqual(href, ['https://example.com/blanket', 'noopener noreferrer nofollow', '_blank']);
  });
  await test('6. owner can edit and remove an item', async () => {
    await cardAction(chris, 'Tea set', 'Edit'); await chris.waitForSelector('dialog[open] #f-name');
    await chris.click('#f-name', { clickCount: 3 }); await chris.type('#f-name', 'Tea set deluxe');
    await clickText(chris, 'Save changes', 'dialog[open] button'); await waitFor(async () => (await txt(chris)).includes('Tea set deluxe'), 'edit');
    await addWish(chris, 'Temp wish', '', '');
    await cardAction(chris, 'Temp wish', 'Remove'); await confirm(chris, 'Yes, remove it');
    await waitFor(async () => !(await txt(chris)).includes('Temp wish'), 'removal');
  });

  console.log('\nReservations');
  const bella = await login('Bella', '2222');
  await gotoList(bella, 'Chris');
  await test('3/4. other participants can browse the list but see no edit controls', async () => {
    const t = await txt(bella); assert.match(t, /Chris's Wishlist/); assert.match(t, /Cozy blanket/);
    assert.equal(await bella.$$eval('article button', (b) => b.filter((x) => /Edit|Remove/.test(x.textContent)).length), 0);
    assert.doesNotMatch(t, /Add a wish/);
  });
  await test('7. reserve asks for confirmation, then shows "Reserved by you" with Confirm / Cancel', async () => {
    await cardAction(bella, 'Cozy blanket', 'Reserve this gift'); await confirm(bella, 'Yes, reserve it');
    await waitFor(async () => /Reserved by you/.test(await txt(bella)), 'reserved');
    const labels = await bella.$$eval('article[aria-label="Cozy blanket"] button', (b) => b.map((x) => x.textContent.trim()));
    assert.deepEqual(labels, ['Confirm purchase', 'Cancel reservation']);
  });
  const mia = await login('Mia', '3333'); await gotoList(mia, 'Chris');
  await test('8/16. another participant sees "Reserved by Bella" and cannot reserve it', async () => {
    assert.match(await txt(mia), /Reserved by Bella/);
    assert.equal(await mia.evaluate(() => document.querySelector('article[aria-label="Cozy blanket"]').querySelectorAll('button').length), 0);
  });
  await test('15. owner sees Reserved, but no page, payload or token-based API call identifies Bella', async () => {
    await gotoList(chris, 'Chris');
    const t = await txt(chris); assert.match(t, /Reserved/); assert.doesNotMatch(t, /Bella/);
    const html = await chris.content(); assert.ok(!html.includes(ids.Bella)); assert.ok(!/Reserved by/.test(html));
    for (const url of [`/wishlist/${ids.Chris}`, '/', '/reservations']) {
      const body = await chris.evaluate(async (u) => (await fetch(u, { headers: { RSC: '1' } })).text(), url);
      assert.ok(!body.includes(ids.Bella), `payload of ${url} leaked Bella's id`); assert.ok(!/"reserver_id"/.test(body));
    }
    await chris.goto(base + '/'); assert.doesNotMatch(await txt(chris), /Bella/);
    // the token the browser receives for Realtime/API cannot read reservation identities on Chris's wishlist
    const tok = await chris.evaluate(async () => (await (await fetch('/api/realtime-token')).json()).token);
    const rows = await (await fetch(`http://localhost:${ports.proxy}/rest/v1/reservations?select=*`, { headers: { apikey: 'x', Authorization: 'Bearer ' + tok } })).json();
    assert.ok(Array.isArray(rows) && rows.filter((r) => r.owner_id === ids.Chris).length === 0);
    const asBella = await bella.evaluate(async () => (await (await fetch('/api/realtime-token')).json()).token);
    const bRows = await (await fetch(`http://localhost:${ports.proxy}/rest/v1/reservations?select=*`, { headers: { apikey: 'x', Authorization: 'Bearer ' + asBella } })).json();
    assert.ok(bRows.some((r) => r.owner_id === ids.Chris && r.reserver_id === ids.Bella));
  });
  await test('17. the reserver sees the item on My Reservations with the owner name and actions', async () => {
    await bella.goto(base + '/reservations'); await bella.waitForSelector('h1');
    const t = await txt(bella); assert.match(t, /For\s*Chris/i); assert.match(t, /Cozy blanket/); assert.match(t, /Confirm purchase/); assert.match(t, /Cancel reservation/);
  });
  await test('10/11. cancel (with confirmation) frees the item for everyone', async () => {
    await gotoList(bella, 'Chris'); await cardAction(bella, 'Cozy blanket', 'Cancel reservation'); await confirm(bella, 'Yes, cancel it');
    await waitFor(async () => /Your reservation has been cancelled/.test(await txt(bella)), 'cancel toast');
    await mia.reload(); await mia.waitForSelector('h1');
    assert.equal(await mia.evaluate(() => [...document.querySelector('article[aria-label="Cozy blanket"]').querySelectorAll('button')].map((b) => b.textContent.trim()).join()), 'Reserve this gift');
  });
  await test('9/12. confirm purchase -> Purchased by Bella for everyone; stays final', async () => {
    await cardAction(bella, 'Cozy blanket', 'Reserve this gift'); await confirm(bella, 'Yes, reserve it'); await waitFor(async () => /Reserved by you/.test(await txt(bella)), 'reserved again');
    await cardAction(bella, 'Cozy blanket', 'Confirm purchase'); await confirm(bella, 'Yes, I bought it');
    await waitFor(async () => /You bought this/.test(await txt(bella)), 'purchased');
    await mia.reload(); await mia.waitForSelector('h1'); assert.match(await txt(mia), /Purchased by Bella/);
    await gotoList(chris, 'Chris'); const t = await txt(chris); assert.match(t, /Purchased/); assert.doesNotMatch(t, /Bella/);
    const st = (await admin.query(`select status, purchased_at from reservations where reserver_id=$1 and status='purchased'`, [ids.Bella])).rows[0];
    assert.ok(st && st.purchased_at);
    assert.equal(await bella.$$eval('article[aria-label="Cozy blanket"] button', (b) => b.length), 0);
  });
  await test('14. two people pressing Reserve at the same moment: exactly one wins, the other gets the friendly message', async () => {
    const noah = await login('Noah', '4444'); await gotoList(noah, 'Chris'); await gotoList(mia, 'Chris');
    for (const p of [noah, mia]) { await cardAction(p, 'Race item', 'Reserve this gift'); await p.waitForSelector('dialog[open]'); }
    await Promise.all([noah, mia].map((p) => p.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Yes, reserve it').click())));
    await sleep(2500);
    const outcomes = await Promise.all([noah, mia].map(txt));
    assert.equal(outcomes.filter((t) => /Reserved by you/.test(t)).length, 1, 'one winner');
    assert.equal(outcomes.filter((t) => /Sorry! Someone has just reserved this item\./.test(t)).length, 1, 'one friendly loser');
    assert.equal((await admin.query(`select count(*)::int n from reservations where item_id=(select id from wishlist_items where item_name='Race item') and status in ('reserved','purchased')`)).rows[0].n, 1);
    await noah.browserContext().close();
  });
  await test('owner is offered no Reserve button on their own wishlist', async () => {
    assert.equal(await chris.$$eval('article button', (b) => b.filter((x) => /Reserve/.test(x.textContent)).length), 0);
  });
  await test('19. data persists across logout, a fresh browser and a new login', async () => {
    await clickText(chris, 'Log out'); await chris.waitForFunction(() => location.pathname === '/login');
    const again = await login('Chris', '1111'); await gotoList(again, 'Chris');
    const t = await txt(again); assert.match(t, /Cozy blanket/); assert.match(t, /Tea set deluxe/); assert.match(t, /Purchased/);
  });
  await test('20. phone layout: no horizontal scroll on home, wishlist and reservations at 360px', async () => {
    const p = await open(); await p.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true });
    await p.goto(base + '/login'); await clickText(p, 'Bella', 'button'); await p.type('#pin', '2222');
    await p.waitForFunction(() => location.pathname === '/');
    for (const u of ['/', `/wishlist/${ids.Chris}`, '/reservations']) { await p.goto(base + u); await p.waitForSelector('h1'); await sleep(300); const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(over <= 0, `${u} overflows by ${over}px`); }
  });
  await test('upload endpoint accepts a real image and rejects a disguised file', async () => {
    const pg2 = await login('Chris', '1111');
    const res = await pg2.evaluate(async () => {
      const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
      const fake = new TextEncoder().encode('<script>alert(1)</script>');
      const send = async (bytes, name, type) => { const fd = new FormData(); fd.append('file', new File([bytes], name, { type }), name); const r = await fetch('/api/upload', { method: 'POST', body: fd }); return [r.status, await r.json()]; };
      return { ok: await send(png, 'a.png', 'image/png'), bad: await send(fake, 'evil.png', 'image/png') };
    });
    assert.equal(res.ok[0], 200); assert.match(res.ok[1].url, /\/storage\/v1\/object\/public\/wishlist-images\/.+\.png$/);
    assert.equal(res.bad[0], 415);
  });
  await admin.end();
} catch (e) { console.error('E2E HARNESS ERROR', e); failed++; }
finally {
  await browser?.close().catch(() => {});
  for (const p of procs) { try { p.kill('SIGTERM'); } catch { /* already gone */ } }
  gw?.close();
  await server.stop().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`\n${passed} passed${failed ? `, ${failed} FAILED` : ''}`);
process.exit(failed ? 1 : 0);
