import Link from 'next/link';
import { getSession } from '@/lib/session';
import { userClient } from '@/lib/supabase-server';
import { getMyReservations, getParticipants } from '@/lib/data';
import { ReservationRow } from '@/components/reservation-row';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Reservations' };

export default async function ReservationsPage() {
  const session = (await getSession())!;
  const db = await userClient(session.participantId);
  const people = await getParticipants(db);
  const rows = await getMyReservations(db, session.participantId, people);
  const todo = rows.filter((r) => r.status === 'reserved');
  const done = rows.filter((r) => r.status === 'purchased');
  return (
    <div className="mx-auto max-w-3xl px-4 pt-5">
      <Link href="/" className="inline-flex min-h-[44px] items-center text-sm font-extrabold text-forest hover:underline">← Back to the tree</Link>
      <h1 className="text-4xl text-pine sm:text-5xl">My Reservations</h1>
      <p className="mt-1 text-sm font-bold text-bark">Only you can see this page. Your friends see that a gift is taken, not what else is on your list.</p>

      {rows.length === 0 && (
        <div className="paper mt-6 px-6 py-8 text-center">
          <p className="font-display text-3xl text-pine">Nothing reserved yet</p>
          <p className="mx-auto mt-1 max-w-md font-semibold text-bark">Pick an ornament on the tree, open a wishlist and reserve something lovely.</p>
          <Link href="/" className="btn btn-primary mt-4">Visit the tree</Link>
        </div>
      )}
      {todo.length > 0 && <Section title={`Still to buy (${todo.length})`}>{todo.map((r) => <ReservationRow key={r.item_id} r={r} />)}</Section>}
      {done.length > 0 && <Section title={`Bought (${done.length})`}>{done.map((r) => <ReservationRow key={r.item_id} r={r} />)}</Section>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mt-6"><h2 className="mb-2 text-2xl text-forest">{title}</h2><div className="grid gap-3">{children}</div></section>;
}
