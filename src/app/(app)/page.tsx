import { getSession } from '@/lib/session';
import { userClient } from '@/lib/supabase-server';
import { getItemCountsByOwner, getParticipants, getSettings, getStats } from '@/lib/data';
import { daysUntil } from '@/lib/format';
import { HomeView } from '@/components/home-view';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = (await getSession())!;
  const db = await userClient(session.participantId);
  const [people, settings, stats, counts] = await Promise.all([getParticipants(db), getSettings(db), getStats(db), getItemCountsByOwner(db)]);
  const me = people.find((p) => p.id === session.participantId)!;
  return <HomeView people={people} me={me} stats={stats} counts={counts} days={daysUntil(settings.eventDate, settings.timeZone)} eventName={settings.eventName} />;
}
