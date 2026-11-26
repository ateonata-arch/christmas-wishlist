import { NextResponse, type NextRequest } from 'next/server';
import { readSessionToken, SESSION_COOKIE } from '@/lib/session';

// Everything except the login page and static assets needs a valid session cookie.
// (Real authorization still happens in the database via Row Level Security.)
export async function proxy(req: NextRequest) {
  const session = await readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (session) return NextResponse.next();
  // design-preview route with fake data; only exists when UI_PREVIEW=1 (never set in production)
  if (process.env.UI_PREVIEW === '1' && req.nextUrl.pathname.startsWith('/dev/')) return NextResponse.next();

  if (req.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Please log in first.' }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!login|_next/static|_next/image|favicon.ico|icon.svg|robots.txt).*)'],
};
