'use client';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { saveItemAction } from '@/app/actions';
import type { WishItem } from '@/lib/types';
import { PRIORITY_LABEL, type Priority } from '@/lib/format';
import { Modal } from './modal';
import { SafeImage } from './safe-image';
import { useToast } from './toast';

const groupDigits = (d: string) => d.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.86));
    if (blob) return blob;
  } catch { /* fall through to the original file */ }
  return file;
}

export function ItemFormDialog({ open, item, onClose }: { open: boolean; item: WishItem | null; onClose: () => void }) {
  const titleId = useId();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const [image, setImage] = useState('');
  const [desc, setDesc] = useState('');
  const [price, setPrice] = useState('');
  const [priority, setPriority] = useState<Priority | ''>('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [suggest, setSuggest] = useState<{ image: string; title: string | null } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastPreviewed = useRef('');

  useEffect(() => {
    if (!open) return;
    setName(item?.item_name ?? ''); setLink(item?.product_url ?? ''); setImage(item?.image_url ?? '');
    setDesc(item?.description ?? ''); setPrice(item?.estimated_price != null ? String(item.estimated_price) : '');
    setPriority(item?.priority ?? ''); setError(''); setSuggest(null); lastPreviewed.current = item?.product_url ?? '';
  }, [open, item]);

  async function previewLink() {
    const v = link.trim();
    if (!v || v === lastPreviewed.current) return;
    lastPreviewed.current = v;
    try {
      const r = await fetch(`/api/link-preview?url=${encodeURIComponent(/^https?:\/\//i.test(v) ? v : 'https://' + v)}`);
      if (!r.ok) return;
      const j = (await r.json()) as { image: string | null; title: string | null };
      if (!name.trim() && j.title) setName(j.title.slice(0, 120));
      if (j.image && !image.trim()) setSuggest({ image: j.image, title: j.title });
    } catch { /* previews are a nice-to-have */ }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setUploading(true); setError('');
    try {
      const blob = await shrink(file);
      const fd = new FormData();
      fd.append('file', blob, 'wish.jpg');
      const r = await fetch('/api/upload', { method: 'POST', body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Upload failed');
      setImage(j.url); setSuggest(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The photo could not be uploaded.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    start(async () => {
      const r = await saveItemAction(item?.id ?? null, {
        item_name: name, product_url: link, image_url: image, description: desc,
        estimated_price: price === '' ? null : Number(price), priority: priority === '' ? null : priority,
      });
      if (!r.ok) { setError(r.error); return; }
      toast(item ? 'Your wish has been updated.' : 'Added to your wishlist!', 'ok');
      onClose();
    });
  }

  return (
    <Modal open={open} onClose={pending ? () => {} : onClose} labelledBy={titleId}>
      <form onSubmit={submit} className="p-5 sm:p-6" noValidate>
        <h2 id={titleId} className="mb-4 text-3xl text-pine">{item ? 'Edit your wish' : 'Add a wish'}</h2>
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="f-name">What would you love? *</label>
            <input id="f-name" className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required autoComplete="off" placeholder="e.g. Cozy knitted blanket" />
          </div>
          <div>
            <label className="label" htmlFor="f-link">Product link</label>
            <input id="f-link" className="field" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} onBlur={previewLink} autoComplete="off" placeholder="https://…" />
            <p className="hint mt-1">Optional. We’ll try to find a picture from the page.</p>
          </div>

          <div>
            <span className="label">Picture</span>
            <div className="flex items-center gap-3">
              <SafeImage src={image || null} alt="" className="h-20 w-20 shrink-0 rounded-xl border-2 border-bark/30" />
              <div className="flex flex-1 flex-col gap-2">
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" id="f-file" onChange={(e) => onFile(e.target.files?.[0])} />
                <label htmlFor="f-file" className={`btn btn-ghost cursor-pointer ${uploading ? 'opacity-60' : ''}`}>{uploading ? 'Uploading…' : image ? 'Change photo' : 'Upload a photo'}</label>
                {image && <button type="button" className="text-left text-sm font-bold text-burgundy underline" onClick={() => setImage('')}>Remove picture</button>}
              </div>
            </div>
            {suggest && (
              <div className="mt-3 flex items-center gap-3 rounded-xl border-2 border-dashed border-gold bg-[#fbf1d3] p-2">
                <SafeImage src={suggest.image} alt="" className="h-14 w-14 shrink-0 rounded-lg" />
                <p className="flex-1 text-sm font-bold text-pine">Found a picture on that page.</p>
                <button type="button" className="btn btn-gold !min-h-[40px] !py-1" onClick={() => { setImage(suggest.image); setSuggest(null); }}>Use it</button>
              </div>
            )}
            <label className="label mt-3" htmlFor="f-img">…or paste an image address</label>
            <input id="f-img" className="field" type="url" inputMode="url" value={image} onChange={(e) => setImage(e.target.value)} placeholder="https://…" autoComplete="off" />
          </div>

          <div>
            <label className="label" htmlFor="f-desc">Details (size, colour, model…)</label>
            <textarea id="f-desc" className="field min-h-24" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={2000} rows={3} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="f-price">Estimated price</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-extrabold text-bark">Rp</span>
                <input id="f-price" className="field !pl-10" inputMode="numeric" autoComplete="off" value={groupDigits(price)} placeholder="150.000"
                  onChange={(e) => setPrice(e.target.value.replace(/\D/g, '').slice(0, 12))} />
              </div>
              <p className="hint mt-1">Just a guide for your friends.</p>
            </div>
            <fieldset>
              <legend className="label">How much do you want it?</legend>
              <div className="flex flex-wrap gap-2">
                {(['must_have', 'would_love', 'just_an_idea'] as Priority[]).map((p) => (
                  <label key={p} className={`cursor-pointer rounded-full border-2 px-3 py-2 text-sm font-extrabold ${priority === p ? 'border-forest bg-forest text-paper' : 'border-bark/40 bg-[#fffdf8] text-pine'}`}>
                    <input type="radio" name="priority" className="sr-only" checked={priority === p} onChange={() => setPriority(p)} />
                    {PRIORITY_LABEL[p]}
                  </label>
                ))}
                {priority && <button type="button" className="px-2 text-sm font-bold text-bark underline" onClick={() => setPriority('')}>Clear</button>}
              </div>
            </fieldset>
          </div>
        </div>

        {error && <p role="alert" className="mt-4 rounded-xl border-2 border-cranberry bg-[#fbe9e4] px-3 py-2 text-sm font-bold text-burgundy">{error}</p>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={pending}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={pending || uploading}>{pending ? 'Saving…' : item ? 'Save changes' : 'Add to my wishlist'}</button>
        </div>
      </form>
    </Modal>
  );
}
