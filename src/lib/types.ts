import type { ItemState, Priority } from './format';

export type Participant = { id: string; name: string; sort_order: number };

export type WishItem = {
  id: string;
  owner_id: string;
  item_name: string;
  product_url: string | null;
  image_url: string | null;
  description: string | null;
  estimated_price: number | null;
  priority: Priority | null;
  created_at: string;
  status: ItemState;
  /** Never populated for the wishlist owner: the database does not return those rows to them. */
  claimedBy: { id: string; name: string; isMe: boolean } | null;
};

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string };
