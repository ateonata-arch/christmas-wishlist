'use client';
import { useState, useTransition } from 'react';
import { cancelReservationAction, confirmPurchaseAction, reserveAction } from '@/app/actions';
import { ConfirmDialog } from './confirm-dialog';
import { useToast } from './toast';

type Kind = 'reserve' | 'purchase' | 'cancel';

export function ReservationControls({ itemId, itemName, ownerName, status, mine, compact }: {
  itemId: string; itemName: string; ownerName: string; status: 'available' | 'reserved' | 'purchased'; mine: boolean; compact?: boolean;
}) {
  const toast = useToast();
  const [kind, setKind] = useState<Kind | null>(null);
  const [pending, start] = useTransition();

  function run() {
    if (!kind) return;
    const fn = kind === 'reserve' ? reserveAction : kind === 'purchase' ? confirmPurchaseAction : cancelReservationAction;
    start(async () => {
      const r = await fn(itemId);
      setKind(null);
      if (r.ok) toast(r.message ?? 'Done!', 'ok'); else toast(r.error, 'error');
    });
  }

  const copy = {
    reserve: { title: 'Reserve this gift?', confirm: 'Yes, reserve it', tone: 'primary' as const, cancel: 'Not yet',
      body: <>You’re about to reserve <b>{itemName}</b> for {ownerName}. Nobody else will be able to reserve it, and {ownerName} will only see that it’s taken, never by whom. You can confirm the purchase or cancel any time.</> },
    purchase: { title: 'Mark as purchased?', confirm: 'Yes, I bought it', tone: 'primary' as const, cancel: 'Not yet',
      body: <>This tells everyone that <b>{itemName}</b> for {ownerName} has been bought. Once confirmed it can’t be undone.</> },
    cancel: { title: 'Cancel your reservation?', confirm: 'Yes, cancel it', tone: 'danger' as const, cancel: 'Keep it',
      body: <>The reservation for <b>{itemName}</b> will be released and anyone can reserve it again.</> },
  };

  let buttons: React.ReactNode = null;
  if (status === 'available') {
    buttons = <button type="button" className="btn btn-primary w-full" onClick={() => setKind('reserve')}>Reserve this gift</button>;
  } else if (status === 'reserved' && mine) {
    buttons = (
      <div className={`flex gap-2 ${compact ? 'flex-wrap' : 'flex-col sm:flex-row'}`}>
        <button type="button" className="btn btn-gold flex-1" onClick={() => setKind('purchase')}>Confirm purchase</button>
        <button type="button" className="btn btn-danger flex-1" onClick={() => setKind('cancel')}>Cancel reservation</button>
      </div>
    );
  }
  return (
    <>
      {buttons}
      {kind && (
        <ConfirmDialog open title={copy[kind].title} confirmLabel={copy[kind].confirm} cancelLabel={copy[kind].cancel} tone={copy[kind].tone} busy={pending} onConfirm={run} onClose={() => setKind(null)}>
          {copy[kind].body}
        </ConfirmDialog>
      )}
    </>
  );
}
