import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { userClient } from '@/lib/supabase-server';
import { getParticipants } from '@/lib/data';
import { AppNav } from '@/components/app-nav';
import { ToastProvider } from '@/components/toast';
import { RealtimeSync } from '@/components/realtime-sync';
import { Snow } from '@/components/scene/snow';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');
  const people = await getParticipants(await userClient(session.participantId));
  const me = people.find((p) => p.id === session.participantId);
  if (!me) redirect('/login');
  return (
    <ToastProvider>
      <Snow />
      <AppNav meId={me.id} meName={me.name} />
      <main className="page-in pb-28 md:pb-12">{children}</main>
      <RealtimeSync />
    </ToastProvider>
  );
}
