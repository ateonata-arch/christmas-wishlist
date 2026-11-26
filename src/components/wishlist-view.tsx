'use client';
import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import type { WishItem } from '@/lib/types';
import { deleteItemAction } from '@/app/actions';
import { ItemCard } from './item-card';
import { ItemFormDialog } from './item-form';
import { ConfirmDialog } from './confirm-dialog';
import { useToast } from './toast';

const ORDER = { must_have: 0, would_love: 1, just_an_idea: 2 } as const;

export function WishlistView({ ownerName, isOwner, items }: { ownerName: string; isOwner: boolean; items: WishItem[] }) {
  const toast = useToast();
  const [editing, setEditing] = useState<WishItem | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<WishItem | null>(null);
  const [pending, start] = useTransition();

  const sorted = useMemo(() => [...items].sort((a, b) => (a.priority ? ORDER[a.priority] : 3) - (b.priority ? ORDER[b.priority] : 3)), [items]);
  const counts = items.reduce((s, i) => ({ ...s, [i.status]: s[i.status] + 1 }), { available: 0, reserved: 0, purchased: 0 });

  function confirmDelete() {
    if (!deleting) return;
    const id = deleting.id;
    start(async () => {
      const r = await deleteItemAction(id);
      setDeleting(null);
      toast(r.ok ? 'That wish has been removed.' : r.error, r.ok ? 'ok' : 'error');
    });
  }

  let empty: React.ReactNode = null;
  if (items.length === 0) {
    empty = isOwner
      ? <Empty title="Your list is empty" text="Add your first wish and let your friends know what would make your Christmas." />
      : <Empty title="No wishes here yet!" text="Maybe this person is still thinking about what they’d love." />;
  } else if (!isOwner && counts.available === 0 && counts.reserved === 0) {
    empty = <Empty title="All wrapped up!" text={`Every gift on ${ownerName}'s list has been bought. What a thoughtful bunch!`} tone="good" />;
  } else if (!isOwner && counts.available === 0) {
    empty = <Empty title="Every wish is spoken for" text={`All of ${ownerName}'s wishes have been reserved. Time to peek at someone else's list!`} tone="good" />;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pt-5">
      <Link href="/" className="inline-flex min-h-[44px] items-center gap-1 text-sm font-extrabold text-forest hover:underline">← Back to the tree</Link>
      <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl text-pine sm:text-5xl">{isOwner ? 'My Wishlist' : `${ownerName}'s Wishlist`}</h1>
          <p className="mt-1 text-sm font-bold text-bark">
            {items.length === 0 ? 'No wishes yet' : `${items.length} ${items.length === 1 ? 'wish' : 'wishes'} · ${counts.available} available · ${counts.reserved} reserved · ${counts.purchased} purchased`}
          </p>
        </div>
        {isOwner && <button type="button" className="btn btn-primary hidden sm:inline-flex" onClick={() => setAdding(true)}>+ Add a wish</button>}
      </div>

      {isOwner && (
        <p className="paper mt-4 !bg-[#f3ecd7] px-4 py-3 text-sm font-bold text-pine">
          🎁 Surprise-safe: you can see whether a wish is available, reserved or purchased, but never who is behind it.
        </p>
      )}

      {empty && <div className="mt-6">{empty}</div>}

      {sorted.length > 0 && (
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map((it) => (
            <ItemCard key={it.id} item={it} isOwner={isOwner} ownerName={ownerName} onEdit={() => setEditing(it)} onDelete={() => setDeleting(it)} />
          ))}
        </div>
      )}

      {isOwner && (
        <button type="button" onClick={() => setAdding(true)} aria-label="Add a wish"
          className="sm:hidden fixed bottom-20 right-4 z-30 grid h-14 w-14 place-items-center rounded-full bg-burgundy text-paper text-3xl shadow-lg border-2 border-paper">+</button>
      )}

      {isOwner && <ItemFormDialog open={adding || !!editing} item={editing} onClose={() => { setAdding(false); setEditing(null); }} />}
      {deleting && (
        <ConfirmDialog open title="Remove this wish?" confirmLabel="Yes, remove it" cancelLabel="Keep it" tone="danger" busy={pending} onConfirm={confirmDelete} onClose={() => setDeleting(null)}>
          <b>{deleting.item_name}</b> will be taken off your wishlist.
        </ConfirmDialog>
      )}
    </div>
  );
}

function Empty({ title, text, tone }: { title: string; text: string; tone?: 'good' }) {
  return (
    <div className={`paper px-6 py-8 text-center ${tone === 'good' ? '!bg-[#eef5e8]' : ''}`}>
      <p className="font-display text-3xl text-pine">{title}</p>
      <p className="mx-auto mt-1 max-w-md font-semibold text-bark">{text}</p>
    </div>
  );
}
