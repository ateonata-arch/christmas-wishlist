import { HomeScene } from './scene/home-scene';
import { MotionToggle } from './motion-toggle';
import { logoutAction } from '@/app/actions';
import type { Participant } from '@/lib/types';

export function HomeView({ people, me, stats, counts, days, eventName }: {
  people: Participant[]; me: Participant; stats: { available: number; reserved: number; purchased: number };
  counts: Record<string, { total: number; available: number }>; days: number; eventName: string;
}) {
  const countdown =
    days > 1 ? { big: String(days), small: `days until ${eventName}` }
    : days === 1 ? { big: '1', small: `day until ${eventName}` }
    : days === 0 ? { big: '🎄', small: `It's ${eventName} today!` }
    : { big: '✨', small: `${eventName} has come and gone. We hope it was magical!` };
  const total = stats.available + stats.reserved + stats.purchased;
  return (
    <div>
      <section className="mx-auto max-w-3xl px-4 pt-6 pb-4 text-center">
        <p className="font-display text-xl text-burgundy sm:text-2xl">Welcome in, {me.name}!</p>
        <h1 className="mt-1 text-[2.6rem] leading-[1.02] text-pine sm:text-6xl">Our Christmas Wishlist</h1>
        <p className="mx-auto mt-2 max-w-md text-balance text-[1.02rem] font-semibold text-bark">A little something for everyone, wrapped in Christmas magic.</p>
        <div className="mt-4 inline-flex items-center gap-3 paper px-5 py-2" aria-live="polite">
          <span className="font-display text-4xl text-burgundy leading-none">{countdown.big}</span>
          <span className="max-w-[12rem] text-left text-sm font-extrabold leading-tight text-pine">{countdown.small}</span>
        </div>
        <p className="mt-3 text-sm font-bold text-forest">Tap an ornament on the tree to peek at someone’s wishlist.</p>
      </section>

      <HomeScene people={people} me={me.id} counts={counts} />

      <section className="mx-auto max-w-3xl px-4 pt-6" aria-labelledby="activity">
        <h2 id="activity" className="mb-2 text-center text-2xl text-pine">Wishlist activity</h2>
        <dl className="grid grid-cols-3 gap-2 sm:gap-4 text-center">
          <Stat label="Available" value={stats.available} tone="text-forest" />
          <Stat label="Reserved" value={stats.reserved} tone="text-[#9a7420]" />
          <Stat label="Purchased" value={stats.purchased} tone="text-burgundy" />
        </dl>
        <p className="mt-2 text-center text-sm font-semibold text-bark">{total} {total === 1 ? 'wish' : 'wishes'} across the tree so far.</p>
        <div className="mt-6 flex flex-col items-center gap-1">
          <form action={logoutAction}><button className="btn btn-ghost">Log out</button></form>
          <MotionToggle />
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="paper px-2 py-3">
      <dd className={`font-display text-4xl leading-none ${tone}`}>{value}</dd>
      <dt className="mt-1 text-xs font-extrabold uppercase tracking-wide text-bark sm:text-sm">{label}</dt>
    </div>
  );
}
