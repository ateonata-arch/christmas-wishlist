import { NextResponse } from 'next/server';
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import { getSession } from '@/lib/session';

export const runtime = 'nodejs';

// ---- SSRF protection: never let this endpoint talk to private/internal addresses ----------
function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff');
}

// Validate the address at connection time (not before), so DNS tricks can't swap it afterwards.
const safeLookup: net.LookupFunction = (host, options, cb) => {
  dns.lookup(host, { ...options, all: true }, (err, addrs) => {
    if (err) return (cb as any)(err);
    const list = addrs as dns.LookupAddress[];
    const ok = list.filter((a) => !isPrivateIp(a.address));
    if (!ok.length) return (cb as any)(new Error('blocked address'));
    (options as any).all ? (cb as any)(null, ok) : (cb as any)(null, ok[0].address, ok[0].family);
  });
};

function fetchHtml(urlStr: string, hops = 0): Promise<{ html: string; finalUrl: string }> {
  return new Promise((resolve, reject) => {
    let u: URL;
    try { u = new URL(urlStr); } catch { return reject(new Error('bad url')); }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return reject(new Error('bad protocol'));
    if (u.username || u.password) return reject(new Error('bad url'));
    if (net.isIP(u.hostname) && isPrivateIp(u.hostname)) return reject(new Error('blocked address'));
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(u, {
      method: 'GET', lookup: safeLookup as any, timeout: 5000,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; ChristmasWishlistBot/1.0)', accept: 'text/html,application/xhtml+xml', 'accept-language': 'en,id;q=0.8' },
    }, (res) => {
      const code = res.statusCode ?? 0;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.resume();
        if (hops >= 3) return reject(new Error('too many redirects'));
        return fetchHtml(new URL(res.headers.location, u).toString(), hops + 1).then(resolve, reject);
      }
      if (code !== 200 || !String(res.headers['content-type'] ?? '').includes('html')) { res.resume(); return reject(new Error('not html')); }
      let size = 0; const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => { size += c.length; chunks.push(c); if (size > 600_000) { res.destroy(); resolve({ html: Buffer.concat(chunks).toString('utf8'), finalUrl: u.toString() }); } });
      res.on('end', () => resolve({ html: Buffer.concat(chunks).toString('utf8'), finalUrl: u.toString() }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end();
  });
}

function meta(html: string, keys: string[]): string | null {
  for (const key of keys) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']+)["']`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${key}["']`, 'i');
    const m = html.match(re1) ?? html.match(re2);
    if (m) return m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
  }
  return null;
}

export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 });
  const target = new URL(req.url).searchParams.get('url') ?? '';
  try {
    const { html, finalUrl } = await fetchHtml(target);
    let image = meta(html, ['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']);
    if (image) { try { const abs = new URL(image, finalUrl); image = /^https?:$/.test(abs.protocol) ? abs.toString() : null; } catch { image = null; } }
    const title = meta(html, ['og:title', 'twitter:title']) ?? html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.trim() ?? null;
    return NextResponse.json({ image, title }, { headers: { 'Cache-Control': 'private, max-age=600' } });
  } catch {
    return NextResponse.json({ image: null, title: null });
  }
}
