'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/actions';

const I = {
  tree: <path d="M12 3 L18 12 H14 L19 19 H5 L10 12 H6 Z M11 19 h2 v3 h-2 z" />,
  list: <path d="M5 4 h14 v16 H5 Z M8.5 9 h7 M8.5 13 h7 M8.5 17 h4" fill="none" />,
  bag: <path d="M6 8 h12 l1 12 H5 Z M9 8 V6 a3 3 0 0 1 6 0 v2 M9.5 14 l2 2 l3.5 -4" fill="none" />,
  door: <path d="M6 3 h9 v18 H6 Z M15 8 l5 4 l-5 4 M20 12 H10" fill="none" />,
};
function Icon({ d }: { d: keyof typeof I }) {
  return <svg viewBox="0 0 24 24" className="h-6 w-6" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" fill="currentColor" aria-hidden="true">{I[d]}</svg>;
}

export function AppNav({ meId, meName }: { meId: string; meName: string }) {
  const path = usePathname();
  const links = [
    { href: '/', label: 'Home', icon: 'tree' as const, active: path === '/' },
    { href: `/wishlist/${meId}`, label: 'My Wishlist', icon: 'list' as const, active: path === `/wishlist/${meId}` },
    { href: '/reservations', label: 'My Reservations', icon: 'bag' as const, active: path === '/reservations' },
  ];
  return (
    <>
      {/* top bar */}
      <header className="sticky top-0 z-40 border-b-2 border-forest/25 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/" className="font-display text-xl sm:text-2xl text-pine leading-none">Our Christmas Wishlist</Link>
          <nav className="hidden md:flex items-center gap-1" aria-label="Main">
            {links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={l.active ? 'page' : undefined}
                className={`rounded-xl px-3 py-2 text-sm font-extrabold ${l.active ? 'bg-forest text-paper' : 'text-forest hover:bg-forest/10'}`}>{l.label}</Link>
            ))}
            <form action={logoutAction}>
              <button className="rounded-xl px-3 py-2 text-sm font-extrabold text-burgundy hover:bg-burgundy/10">Log out</button>
            </form>
          </nav>
          <span className="md:hidden text-sm font-bold text-bark truncate max-w-[40%]">Hi, {meName}</span>
        </div>
      </header>
      {/* bottom tab bar on phones */}
      <nav aria-label="Main" className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t-2 border-forest/25 bg-paper/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <ul className="grid grid-cols-4">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} aria-current={l.active ? 'page' : undefined}
                className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-[.68rem] font-extrabold ${l.active ? 'text-burgundy' : 'text-forest'}`}>
                <Icon d={l.icon} />{l.label.replace('My ', '')}
              </Link>
            </li>
          ))}
          <li>
            <form action={logoutAction} className="h-full">
              <button className="flex min-h-[58px] w-full flex-col items-center justify-center gap-0.5 text-[.68rem] font-extrabold text-bark"><Icon d="door" />Log out</button>
            </form>
          </li>
        </ul>
      </nav>
    </>
  );
}
