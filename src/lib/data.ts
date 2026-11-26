import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Participant, WishItem } from './types';
import type { ItemState } from './format';

export async function getSettings(db: SupabaseClient) {
  const { data } = await db.from('app_settings').select('key,value');
  const m = Object.fromEntries((data ?? []).map((r) => [r.key as string, r.value as string]));
  return {
    eventName: m.event_name ?? 'Christmas',
    eventDate: m.event_date ?? `${new Date().getFullYear()}-12-25`,
    timeZone: m.event_timezone ?? 'Asia/Jakarta',
  };
}

export async function getParticipants(db: SupabaseClient): Promise<Participant[]> {
  const { data, error } = await db.from('participants').select('id,name,sort_order').order('sort_order').order('name');
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Counts by status. Uses item_status, which carries no reserver identity. */
export async function getStats(db: SupabaseClient) {
  const { data, error } = await db.from('item_status').select('status');
  if (error) throw new Error(error.message);
  const s = { available: 0, reserved: 0, purchased: 0 };
  for (const r of data ?? []) s[r.status as ItemState]++;
  return s;
}

/** Per-person item counts for the homepage cards. */
export async function getItemCountsByOwner(db: SupabaseClient) {
  const { data, error } = await db.from('item_status').select('owner_id,status');
  if (error) throw new Error(error.message);
  const out: Record<string, { total: number; available: number }> = {};
  for (const r of data ?? []) {
    const o = (out[r.owner_id] ??= { total: 0, available: 0 });
    o.total++;
    if (r.status === 'available') o.available++;
  }
  return out;
}

export async function getWishlist(db: SupabaseClient, ownerId: string, me: string, people: Participant[]): Promise<WishItem[]> {
  const [{ data: items, error }, { data: statuses }, { data: claims }] = await Promise.all([
    db.from('wishlist_items')
      .select('id,owner_id,item_name,product_url,image_url,description,estimated_price,priority,created_at')
      .eq('owner_id', ownerId).order('created_at'),
    db.from('item_status').select('item_id,status').eq('owner_id', ownerId),
    // For the wishlist owner this returns ZERO rows (Row Level Security), so identities can never reach their browser.
    db.from('reservations').select('item_id,reserver_id,status').eq('owner_id', ownerId).in('status', ['reserved', 'purchased']),
  ]);
  if (error) throw new Error(error.message);
  const st = new Map((statuses ?? []).map((s) => [s.item_id as string, s.status as ItemState]));
  const cl = new Map((claims ?? []).map((c) => [c.item_id as string, c.reserver_id as string]));
  const who = new Map(people.map((p) => [p.id, p.name]));
  return (items ?? []).map((i) => {
    const reserver = cl.get(i.id);
    return {
      ...i,
      status: st.get(i.id) ?? 'available',
      claimedBy: reserver ? { id: reserver, name: who.get(reserver) ?? 'Someone', isMe: reserver === me } : null,
    } as WishItem;
  });
}

export type MyReservation = {
  item_id: string;
  status: 'reserved' | 'purchased';
  reserved_at: string;
  purchased_at: string | null;
  item: { item_name: string; image_url: string | null; product_url: string | null; estimated_price: number | null };
  ownerName: string;
  ownerId: string;
};

export async function getMyReservations(db: SupabaseClient, me: string, people: Participant[]): Promise<MyReservation[]> {
  const { data, error } = await db
    .from('reservations')
    .select('item_id,owner_id,status,reserved_at,purchased_at,item:wishlist_items(item_name,image_url,product_url,estimated_price)')
    .eq('reserver_id', me)
    .in('status', ['reserved', 'purchased'])
    .order('reserved_at', { ascending: false });
  if (error) throw new Error(error.message);
  const who = new Map(people.map((p) => [p.id, p.name]));
  return (data ?? []).flatMap((r) => {
    const item = Array.isArray(r.item) ? r.item[0] : r.item;
    if (!item) return [];
    return [{ ...r, item, ownerId: r.owner_id, ownerName: who.get(r.owner_id) ?? 'Someone' } as MyReservation];
  });
}
