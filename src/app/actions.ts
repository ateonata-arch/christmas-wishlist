'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { adminClient, requireUser } from '@/lib/supabase-server';
import { clearSessionCookie, setSessionCookie } from '@/lib/session';

type Result = { ok: true; id?: string; message?: string } | { ok: false; error: string };
const NOT_LOGGED_IN: Result = { ok: false, error: 'Your session has ended. Please log in again.' };

// ------------------------------------------------------------------ auth
async function clientIp() {
  const h = await headers();
  return h.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || h.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
}

export async function loginAction(participantId: string, pin: string): Promise<Result> {
  if (!z.string().uuid().safeParse(participantId).success || !/^\d{4}$/.test(pin)) {
    return { ok: false, error: 'Please choose your name and enter your 4-digit PIN.' };
  }
  const { data, error } = await adminClient().rpc('attempt_login', { p_participant_id: participantId, p_pin: pin, p_ip: await clientIp() });
  if (error || !data) return { ok: false, error: 'Something went wrong on our side. Please try again in a moment.' };
  if (data.ok) {
    await setSessionCookie(participantId);
    redirect('/');
  }
  if (data.code === 'locked') {
    const mins = Math.max(1, Math.ceil((data.retry_after ?? 60) / 60));
    return { ok: false, error: `Too many tries. Please wait about ${mins} minute${mins === 1 ? '' : 's'} and try again.` };
  }
  const left = typeof data.attempts_left === 'number' ? data.attempts_left : null;
  return { ok: false, error: left !== null ? `That PIN doesn't match. ${left} ${left === 1 ? 'try' : 'tries'} left before a short break.` : "That PIN doesn't match." };
}

export async function logoutAction() {
  await clearSessionCookie();
  redirect('/login');
}

// ------------------------------------------------------------------ wishlist items
const urlField = z
  .string()
  .trim()
  .max(2000, 'That link is too long')
  .transform((v) => (v === '' ? null : /^https?:\/\//i.test(v) ? v : `https://${v}`))
  .refine((v) => {
    if (v === null) return true;
    try { const u = new URL(v); return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.'); } catch { return false; }
  }, 'That doesn\'t look like a valid web link');

const itemSchema = z.object({
  item_name: z.string().trim().min(1, 'Please give your wish a name').max(120, 'Name is too long (120 characters max)'),
  product_url: urlField,
  image_url: urlField,
  description: z.string().trim().max(2000, 'Description is too long (2000 characters max)').transform((v) => v || null),
  estimated_price: z.number().int('Use a whole number').min(0).max(1_000_000_000_000).nullable(),
  priority: z.enum(['must_have', 'would_love', 'just_an_idea']).nullable(),
});
type ItemInput = z.input<typeof itemSchema>;

function firstIssue(e: z.ZodError) { return e.issues[0]?.message ?? 'Please check the form.'; }

export async function saveItemAction(itemId: string | null, input: ItemInput): Promise<Result> {
  const u = await requireUser();
  if (!u) return NOT_LOGGED_IN;
  const parsed = itemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  if (itemId === null) {
    const { data, error } = await u.db.from('wishlist_items').insert({ ...parsed.data, owner_id: u.me }).select('id').single();
    if (error) return { ok: false, error: "We couldn't save that wish. Please try again." };
    revalidatePath('/', 'layout');
    return { ok: true, id: data.id };
  }
  if (!z.string().uuid().safeParse(itemId).success) return { ok: false, error: 'That wish could not be found.' };
  const { data, error } = await u.db.from('wishlist_items').update(parsed.data).eq('id', itemId).select('id');
  if (error) return { ok: false, error: "We couldn't save your changes. Please try again." };
  if (!data?.length) return { ok: false, error: 'You can only edit wishes on your own wishlist.' };
  revalidatePath('/', 'layout');
  return { ok: true, id: itemId };
}

export async function deleteItemAction(itemId: string): Promise<Result> {
  const u = await requireUser();
  if (!u) return NOT_LOGGED_IN;
  if (!z.string().uuid().safeParse(itemId).success) return { ok: false, error: 'That wish could not be found.' };
  const { data, error } = await u.db.from('wishlist_items').delete().eq('id', itemId).select('id');
  if (error) return { ok: false, error: "We couldn't remove that wish. Please try again." };
  if (!data?.length) {
    const { data: st } = await u.db.from('item_status').select('status,owner_id').eq('item_id', itemId).maybeSingle();
    if (st && st.owner_id !== u.me) return { ok: false, error: 'You can only remove wishes from your own wishlist.' };
    if (st && st.status !== 'available') return { ok: false, error: "Someone has already started on this gift, so it can't be removed any more. You can still edit it." };
    return { ok: false, error: 'That wish is already gone.' };
  }
  revalidatePath('/', 'layout');
  return { ok: true };
}

// ------------------------------------------------------------------ reservations
const MESSAGES: Record<string, string> = {
  taken: 'Sorry! Someone has just reserved this item.',
  own_item: "That's on your own wishlist, so it's a surprise for someone else to buy!",
  not_found: 'That wish is no longer on the list.',
  not_yours: "That reservation isn't yours to change.",
  already_purchased: 'This gift is already marked as purchased.',
  not_authenticated: 'Your session has ended. Please log in again.',
};

async function reservationRpc(fn: 'reserve_item' | 'confirm_purchase' | 'cancel_reservation', itemId: string, okMessage: string): Promise<Result> {
  const u = await requireUser();
  if (!u) return NOT_LOGGED_IN;
  if (!z.string().uuid().safeParse(itemId).success) return { ok: false, error: MESSAGES.not_found };
  const { data, error } = await u.db.rpc(fn, { p_item_id: itemId });
  if (error || !data) return { ok: false, error: "Something went wrong and nothing was changed. Please try again." };
  revalidatePath('/', 'layout');
  if (data.ok) return { ok: true, message: okMessage };
  return { ok: false, error: MESSAGES[data.code as string] ?? 'That did not work. Please refresh and try again.' };
}

export async function reserveAction(id: string): Promise<Result> {
  return reservationRpc('reserve_item', id, "It's yours to give! Reserved.");
}
export async function confirmPurchaseAction(id: string): Promise<Result> {
  return reservationRpc('confirm_purchase', id, 'Marked as purchased. Wonderful!');
}
export async function cancelReservationAction(id: string): Promise<Result> {
  return reservationRpc('cancel_reservation', id, 'Your reservation has been cancelled. This gift is available again!');
}
