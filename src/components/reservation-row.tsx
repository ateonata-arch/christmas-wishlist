import Link from 'next/link';
import type { MyReservation } from '@/lib/data';
import { formatIDR } from '@/lib/format';
import { SafeImage } from './safe-image';
import { StatusPill } from './item-card';
import { ReservationControls } from './reservation-controls';

export function ReservationRow({ r }: { r: MyReservation }) {
  const price = formatIDR(r.item.estimated_price);
  return (
    <article className="paper flex gap-3 p-3 sm:gap-4 sm:p-4">
      <SafeImage src={r.item.image_url} alt="" className="h-24 w-24 shrink-0 rounded-xl sm:h-28 sm:w-28" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-xs font-extrabold uppercase tracking-wide text-bark">For <Link className="underline underline-offset-2" href={`/wishlist/${r.ownerId}`}>{r.ownerName}</Link></p>
        <h3 className="break-words text-xl leading-tight text-pine">{r.item.item_name}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={r.status}>{r.status === 'reserved' ? 'Reserved' : 'Purchased'}</StatusPill>
          {price && <span className="text-sm font-extrabold text-[#6b4f10]">{price}</span>}
          {r.item.product_url && <a href={r.item.product_url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm font-extrabold text-burgundy underline underline-offset-4">View product ↗</a>}
        </div>
        {r.status === 'reserved' && (
          <div className="mt-1"><ReservationControls compact itemId={r.item_id} itemName={r.item.item_name} ownerName={r.ownerName} status="reserved" mine /></div>
        )}
      </div>
    </article>
  );
}
