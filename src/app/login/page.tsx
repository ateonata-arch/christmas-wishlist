import { adminClient } from '@/lib/supabase-server';
import { LoginForm } from '@/components/login-form';
import { Snow } from '@/components/scene/snow';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Welcome' };

export default async function LoginPage() {
  // Only names are read here (never PIN data). Done on the server so anonymous visitors get no database access.
  const { data } = await adminClient().from('participants').select('id,name,sort_order').order('sort_order').order('name');
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <Snow />
      <div className="scene-wall !z-0" />
      <main className="relative z-10 mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center px-4 py-10 page-in">
        <svg viewBox="0 0 120 120" className="mb-2 h-24 w-24" aria-hidden="true">
          <g filter="url(#crayon)">
            <path d="M60 14 L84 52 H68 L94 88 H26 L52 52 H36 Z" fill="#385b46" stroke="#1f3a2c" strokeWidth="4" strokeLinejoin="round" />
            <rect x="54" y="88" width="12" height="14" fill="#8b715b" stroke="#5c4636" strokeWidth="3" />
            <polygon points="60,2 64,11 74,11 66,17 69,27 60,21 51,27 54,17 46,11 56,11" fill="#e8c35f" stroke="#a9812f" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="52" cy="60" r="5" fill="#b75c58" /><circle cx="70" cy="76" r="5" fill="#d8b66d" /><circle cx="48" cy="82" r="4.5" fill="#f6ebdd" />
          </g>
        </svg>
        <h1 className="text-center text-5xl leading-none text-pine sm:text-6xl">Our Christmas Wishlist</h1>
        <p className="mt-2 text-center font-semibold text-bark">A little something for everyone, wrapped in Christmas magic.</p>
        <LoginForm people={data ?? []} />
      </main>
    </div>
  );
}
