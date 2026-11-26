'use client';
import { useState, useTransition } from 'react';
import type { WishItem } from '@/lib/types';
import { PRIORITY_LABEL, formatIDR } from '@/lib/format';
import { SafeImage } from './safe-image';
import { ReservationControls } from './reservation-controls';

const PRIORITY_STYLE: Record<string, string> = {
  must_have: 'bg-burgundy text-paper',
  would_love: 'bg-gold text-pine',
  just_an_idea: 'bg-sage text-pine',
};

export function StatusPill({ status, children }: { status: 'available' | 'reserved' | 'purchased'; children: React.ReactNode }) {
  const style = status === 'available' ? 'bg-[#e7f0df] text-forest border-forest/40' : status === 'reserved' ? 'bg-[#f7e9bd] text-[#6b4f10] border-[#b8964f]' : 'bg-[#f3d9d6] text-burgundy border-cranberry/60';
  const dot = status === 'available' ? 'bg-forest' : status === 'reserved' ? 'bg-[#c9a13e]' : 'bg-cranberry';
  return <span className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-sm font-extrabold ${style}`}><span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />{children}</span>;
}

export function ItemCard({ item, isOwner, ownerName, onEdit, onDelete }: {
  item: WishItem; isOwner: boolean; ownerName: string; onEdit: () => void; onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const claimed = item.status !== 'available';
  const long = (item.description?.length ?? 0) > 140;
  const price = formatIDR(item.estimated_price);

  let status: React.ReactNode;
  if (isOwner) {
    // The owner only ever learns the status, never who is behind it.
    status = item.status === 'available' ? <StatusPill status="available">Available</StatusPill>
      : item.status === 'reserved' ? <StatusPill status="reserved">Reserved</StatusPill>
      : <StatusPill status="purchased">Purchased</StatusPill>;
  } else if (item.status === 'available') {
    status = <StatusPill status="available">Available</StatusPill>;
  } else if (item.status === 'reserved') {
    status = <StatusPill status="reserved">{item.claimedBy?.isMe ? 'Reserved by you' : `Reserved by ${item.claimedBy?.name ?? 'someone'}`}</StatusPill>;
  } else {
    status = <StatusPill status="purchased">{item.claimedBy?.isMe ? 'You bought this' : `Purchased by ${item.claimedBy?.name ?? 'someone'}`}</StatusPill>;
  }

  return (
    <article className={`paper overflow-hidden flex flex-col ${claimed && !isOwner && !item.claimedBy?.isMe ? 'opacity-[.93]' : ''}`} aria-label={item.item_name}>
      <div className="relative">
        <SafeImage src={item.image_url} alt="" className={`w-full ${item.image_url ? 'aspect-[4/3]' : 'aspect-[16/7]'}`} />
        {item.status === 'purchased' && <div className="absolute inset-0 bg-pine/25" aria-hidden="true" />}
        {item.priority && (
          <span className={`absolute left-2 top-2 rounded-full px-3 py-1 text-xs font-extrabold shadow ${PRIORITY_STYLE[item.priority]}`}>{PRIORITY_LABEL[item.priority]}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[1.45rem] leading-tight text-pine break-words min-w-0">{item.item_name}</h3>
          {price && <span className="shrink-0 rounded-lg bg-[#f1e3c6] px-2 py-1 text-sm font-extrabold text-[#6b4f10]">{price}</span>}
        </div>
        {item.description && (
          <p className={`text-[.95rem] leading-relaxed text-ink/85 whitespace-pre-line break-words ${open ? '' : 'line-clamp-3'}`}>{item.description}</p>
        )}
        {long && <button type="button" className="self-start text-sm font-extrabold text-forest underline underline-offset-2" onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
        {item.product_url && (
          <a href={item.product_url} target="_blank" rel="noopener noreferrer nofollow" className="self-start text-sm font-extrabold text-burgundy underline underline-offset-4 break-all">
            View product ↗
          </a>
        )}
        <div className="mt-auto flex flex-col gap-3 pt-2">
          <div>{status}</div>
          {isOwner ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-ghost flex-1" onClick={onEdit}>Edit</button>
              {item.status === 'available' && <button type="button" className="btn btn-danger flex-1" onClick={onDelete}>Remove</button>}
            </div>
          ) : (
            <ReservationControls itemId={item.id} itemName={item.item_name} ownerName={ownerName} status={item.status} mine={!!item.claimedBy?.isMe} />
          )}
        </div>
      </div>
    </article>
  );
}
