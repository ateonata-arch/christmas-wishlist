// Visual preview with fake data, for design work without a database. Only works when UI_PREVIEW=1.
import { notFound } from 'next/navigation';
import { HomeView } from '@/components/home-view';
import { WishlistView } from '@/components/wishlist-view';
import { AppNav } from '@/components/app-nav';
import { ToastProvider } from '@/components/toast';
import { Snow } from '@/components/scene/snow';
import { LoginForm } from '@/components/login-form';
import type { WishItem } from '@/lib/types';

const names = ['Mama', 'Papa', 'Liefe', 'Chacha', 'Sam', 'Lieyin', 'Stella', 'Clive', 'Mitchell', 'Justin', 'Martin'];
const people = names.map((name, i) => ({ id: `00000000-0000-4000-8000-0000000000${String(i + 1).padStart(2, '0')}`, name, sort_order: i }));
const mk = (i: number, o: Partial<WishItem>): WishItem => ({ id: `1${i}`, owner_id: people[0].id, item_name: 'Item', product_url: null, image_url: null, description: null, estimated_price: null, priority: null, created_at: '', status: 'available', claimedBy: null, ...o });

export default async function Preview({ searchParams }: { searchParams: Promise<{ view?: string; as?: string }> }) {
  if (process.env.UI_PREVIEW !== '1') notFound();
  const { view, as } = await searchParams;
  const me = people[1];
  if (view === 'login') return <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center px-4 py-10"><h1 className="text-center text-5xl text-pine">Our Christmas Wishlist</h1><LoginForm people={people} /></main>;
  const counts = Object.fromEntries(people.map((p, i) => [p.id, { total: (i * 3) % 7 + 1, available: 1 }]));
  const items: WishItem[] = [
    mk(1, { item_name: 'Cozy knitted blanket', priority: 'must_have', estimated_price: 275000, description: 'Soft grey wool, large size. Great for movie nights on the sofa.', product_url: 'https://example.com/blanket' }),
    mk(2, { item_name: 'Ceramic tea set', priority: 'would_love', estimated_price: 150000, description: 'White with a gold rim.', status: 'reserved', claimedBy: as === 'owner' ? null : { id: me.id, name: 'Bella', isMe: as === 'reserver' } }),
    mk(3, { item_name: 'Scented candle: Pine & Cedar', priority: 'just_an_idea', estimated_price: 89000, status: 'purchased', claimedBy: as === 'owner' ? null : { id: people[3].id, name: 'Noah', isMe: false } }),
    mk(4, { item_name: 'A very long wish name to see how wrapping behaves on small phones', description: 'Long text '.repeat(30) }),
  ];
  return (
    <ToastProvider>
      <Snow />
      <AppNav meId={me.id} meName={me.name} />
      <main className="pb-28">
        {view === 'wishlist'
          ? <WishlistView ownerName="Chris" isOwner={as === 'owner'} items={items} />
          : <HomeView people={people} me={me} stats={{ available: 14, reserved: 6, purchased: 3 }} counts={counts} days={29} eventName="Christmas" />}
      </main>
    </ToastProvider>
  );
}
