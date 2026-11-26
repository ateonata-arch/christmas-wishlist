'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Listens for database changes and re-reads the page's data. The browser connects with a token that
 * identifies the logged-in participant, so Realtime applies Row Level Security: a wishlist owner is
 * never sent events about who reserved their gifts (the `reservations` rows are invisible to them).
 */
export function RealtimeSync() {
  const router = useRouter();
  const [live, setLive] = useState<'connecting' | 'live' | 'down'>('connecting');
  const [online, setOnline] = useState(true);
  const wasDown = useRef(false);

  useEffect(() => {
    let stopped = false;
    let client: SupabaseClient | null = null;
    let channel: RealtimeChannel | null = null;
    let token = '';
    let debounce: ReturnType<typeof setTimeout>;
    let retry: ReturnType<typeof setTimeout>;
    let refresher: ReturnType<typeof setInterval>;

    const refreshSoon = () => { clearTimeout(debounce); debounce = setTimeout(() => router.refresh(), 200); };
    const fetchToken = async () => {
      const r = await fetch('/api/realtime-token', { cache: 'no-store' });
      if (r.status === 401) { window.location.href = '/login'; throw new Error('logged out'); }
      if (!r.ok) throw new Error('token');
      token = (await r.json()).token;
      return token;
    };

    async function start() {
      try { await fetchToken(); } catch { if (!stopped) { setLive('down'); retry = setTimeout(start, 5000); } return; }
      if (stopped) return;
      client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        accessToken: async () => token,
        realtime: { params: { eventsPerSecond: 8 } },
      });
      channel = client.channel('ocw-sync');
      for (const table of ['wishlist_items', 'item_status', 'reservations']) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, refreshSoon);
      }
      channel.subscribe((status) => {
        if (stopped) return;
        if (status === 'SUBSCRIBED') {
          setLive('live');
          if (wasDown.current) { wasDown.current = false; refreshSoon(); } // catch up on anything we missed
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          wasDown.current = true;
          setLive('down');
        }
      });
      refresher = setInterval(async () => {
        try { client?.realtime.setAuth(await fetchToken()); } catch { /* next tick */ }
      }, 45 * 60 * 1000);
    }
    start();

    const onVisible = async () => {
      if (document.visibilityState !== 'visible') return;
      try { client?.realtime.setAuth(await fetchToken()); } catch { /* ignore */ }
      refreshSoon();
    };
    const goOnline = () => { setOnline(true); refreshSoon(); };
    const goOffline = () => setOnline(false);
    setOnline(navigator.onLine);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);

    return () => {
      stopped = true;
      clearTimeout(debounce); clearTimeout(retry); clearInterval(refresher);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      if (channel) client?.removeChannel(channel);
      client?.realtime.disconnect();
    };
  }, [router]);

  if (online && live !== 'down') return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[70] grid place-items-center px-3 pt-2 pointer-events-none">
      <div className="paper !bg-[#fff3d6] px-4 py-2 text-sm font-bold text-bark max-w-md text-center">
        {online ? 'Reconnecting to the tree… updates may be a moment late.' : "You're offline. Your changes will work again once the connection is back."}
      </div>
    </div>
  );
}
