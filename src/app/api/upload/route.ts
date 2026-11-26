import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getSession } from '@/lib/session';
import { adminClient } from '@/lib/supabase-server';

export const runtime = 'nodejs';
const MAX_BYTES = 5 * 1024 * 1024;

// Decide the real file type from the first bytes, never from the file name or declared type.
function sniff(b: Uint8Array): { ext: string; mime: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', mime: 'image/png' };
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return { ext: 'gif', mime: 'image/gif' };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: 'webp', mime: 'image/webp' };
  return null;
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 });

  let form: FormData;
  try { form = await req.formData(); } catch { return NextResponse.json({ error: 'That upload could not be read.' }, { status: 400 }); }
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'No image was attached.' }, { status: 400 });
  if (file.size === 0 || file.size > MAX_BYTES) return NextResponse.json({ error: 'Please choose an image under 5 MB.' }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) return NextResponse.json({ error: 'Please upload a JPG, PNG, WebP or GIF image.' }, { status: 415 });

  const path = `${session.participantId}/${randomUUID()}.${kind.ext}`;
  const admin = adminClient();
  const { error } = await admin.storage.from('wishlist-images').upload(path, bytes, { contentType: kind.mime, cacheControl: '31536000', upsert: false });
  if (error) return NextResponse.json({ error: "The photo couldn't be uploaded. Please try again." }, { status: 502 });
  return NextResponse.json({ url: admin.storage.from('wishlist-images').getPublicUrl(path).data.publicUrl });
}
