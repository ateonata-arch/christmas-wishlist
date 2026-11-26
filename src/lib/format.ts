/** 150000 -> "Rp150.000" */
export function formatIDR(n: number | null | undefined): string | null {
  if (n === null || n === undefined) return null;
  return 'Rp' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Whole calendar days from "today" (in the event's time zone) until the event date (YYYY-MM-DD). */
export function daysUntil(eventDate: string, timeZone: string, now = new Date()): number {
  let today: string;
  try {
    today = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    today = now.toISOString().slice(0, 10);
  }
  const a = Date.parse(today + 'T00:00:00Z');
  const b = Date.parse(eventDate + 'T00:00:00Z');
  return Math.round((b - a) / 86_400_000);
}

export const PRIORITY_LABEL = {
  must_have: 'Must Have',
  would_love: 'Would Love',
  just_an_idea: 'Just an Idea',
} as const;
export type Priority = keyof typeof PRIORITY_LABEL;
export type ItemState = 'available' | 'reserved' | 'purchased';
