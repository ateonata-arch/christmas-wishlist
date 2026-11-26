import Link from 'next/link';
import { MAX_ON_TREE, TreeArt, TreeLights, layoutSlots } from './tree';
import { HangingCards } from './hanging-cards';
import { ArmchairArt, FireplaceArt, GarlandArt, WindowArt } from './decor';
import type { Participant } from '@/lib/types';

/**
 * The cozy illustrated living room. Layout idea:
 *  - phones: the tree fills the width; windows peek in at the edges; garland on top.
 *  - tablets/desktops: a framed picture with fireplace, window and armchair around the tree.
 * The hanging cards are real links positioned in "tree space" so they stay glued to the branches.
 */
export function HomeScene({ people, me, counts }: { people: Participant[]; me: string; counts: Record<string, { total: number; available: number }> }) {
  const onTree = people.slice(0, MAX_ON_TREE);
  const extra = people.slice(MAX_ON_TREE);
  const slots = layoutSlots(onTree.length);
  return (
    <div className="mx-auto w-full max-w-[1180px] md:px-4">
      <div className="scene md:rounded-[28px] md:border-[3px] md:border-[#b99a74]/70 md:shadow-[0_24px_50px_-24px_rgba(58,42,32,.55)] md:aspect-[16/11]">
        <div className="scene-wall" />
        <div className="scene-floor" />
        <div className="scene-rug" />

        <GarlandArt className="left-0 top-0 w-full !h-[5.5%] min-h-[26px]" />

        {/* phone: windows peeking in from the sides */}
        <WindowArt className="md:hidden left-[-9%] top-[3%] w-[30%] opacity-95" />
        <WindowArt className="md:hidden right-[-9%] top-[3%] w-[30%] opacity-95" flip />

        {/* tablet / desktop furniture */}
        <WindowArt className="hidden md:block right-[3%] top-[6%] w-[18.5%]" flip />
        <FireplaceArt className="hidden md:block left-[1.5%] top-[38.5%] w-[26%]" />
        <ArmchairArt className="hidden md:block right-[3.5%] bottom-[9%] w-[19%]" />

        {/* the tree, always the centrepiece */}
        <div className="mx-auto w-full pt-[3%] md:absolute md:left-[26%] md:top-[6%] md:w-[48%] md:pt-0">
          <div className="tree-box">
            <TreeArt slots={slots} />
            <TreeLights />
            <HangingCards people={onTree} slots={slots} me={me} counts={counts} />
          </div>
        </div>
      </div>
      {extra.length > 0 && (
        <ul className="mx-auto mt-4 flex max-w-xl flex-wrap justify-center gap-2 px-4">
          {extra.map((p) => <li key={p.id}><Link href={`/wishlist/${p.id}`} className="btn btn-ghost">{p.name}</Link></li>)}
        </ul>
      )}
    </div>
  );
}
