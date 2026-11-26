import { notFound } from 'next/navigation';
import { z } from 'zod';
import { getSession } from '@/lib/session';
import { userClient } from '@/lib/supabase-server';
import { getParticipants, getWishlist } from '@/lib/data';
import { WishlistView } from '@/components/wishlist-view';

export const dynamic = 'force-dynamic';

export default async function WishlistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const session = (await getSession())!;
  const db = await userClient(session.participantId);
  const people = await getParticipants(db);
  const owner = people.find((p) => p.id === id);
  if (!owner) notFound();
  const items = await getWishlist(db, id, session.participantId, people);
  return <WishlistView ownerName={owner.name} isOwner={owner.id === session.participantId} items={items} />;
}
