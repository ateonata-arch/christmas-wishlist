// Adds / updates the participants and their PINs, and the event settings.
//   1. copy participants.example.json -> participants.local.json   (that file is git-ignored)
//   2. put the real names + PINs in it
//   3. npm run seed
// Reads .env.local for NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
// PINs are hashed (bcrypt) inside the database. Run again any time to change a PIN or name order.
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const file = process.argv[2] ?? 'participants.local.json';
if (!fs.existsSync(file)) {
  console.error(`Cannot find ${file}. Copy participants.example.json to participants.local.json and fill it in.`);
  process.exit(1);
}
const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
const people = cfg.participants ?? [];

const problems = [];
if (people.length < 3) problems.push(`Add at least 3 participants (found ${people.length}).`);
if (people.length > 13) console.warn('Note: only 13 people hang on the tree; extra people appear as buttons below it.');
const names = new Set(), pins = new Set();
for (const p of people) {
  if (!p.name?.trim()) problems.push('A participant has no name.');
  if (!/^\d{4}$/.test(String(p.pin))) problems.push(`${p.name}: PIN must be exactly 4 digits.`);
  if (names.has(p.name?.trim().toLowerCase())) problems.push(`Duplicate name: ${p.name}`);
  if (pins.has(String(p.pin))) problems.push(`Duplicate PIN (each person needs a unique PIN): ${p.name}`);
  names.add(p.name?.trim().toLowerCase()); pins.add(String(p.pin));
}
if (cfg.event?.date && !/^\d{4}-\d{2}-\d{2}$/.test(cfg.event.date)) problems.push('event.date must look like 2026-12-25');
if (problems.length) { console.error('Please fix:\n - ' + problems.join('\n - ')); process.exit(1); }

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.'); process.exit(1); }
const db = createClient(url, key, { auth: { persistSession: false } });

for (const [i, p] of people.entries()) {
  const { error } = await db.rpc('admin_upsert_participant', { p_name: p.name.trim(), p_pin: String(p.pin), p_sort_order: i });
  if (error) { console.error(`Failed for ${p.name}:`, error.message); process.exit(1); }
  console.log(`✓ ${p.name}`);
}
if (cfg.event) {
  const rows = [];
  if (cfg.event.name) rows.push({ key: 'event_name', value: cfg.event.name });
  if (cfg.event.date) rows.push({ key: 'event_date', value: cfg.event.date });
  if (cfg.event.timezone) rows.push({ key: 'event_timezone', value: cfg.event.timezone });
  if (rows.length) {
    const { error } = await db.from('app_settings').upsert(rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })));
    if (error) { console.error('Failed to save event settings:', error.message); process.exit(1); }
    console.log('✓ event settings');
  }
}
console.log('\nDone. Delete participants.local.json when you are finished, so the PINs are not left on your computer.');
