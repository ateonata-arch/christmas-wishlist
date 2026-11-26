'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { loginAction } from '@/app/actions';

type P = { id: string; name: string };

export function LoginForm({ people }: { people: P[] }) {
  const [who, setWho] = useState<P | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { if (who) input.current?.focus(); }, [who]);

  function submit(value: string) {
    if (!who || value.length !== 4 || pending) return;
    setError('');
    start(async () => {
      const r = await loginAction(who.id, value); // on success the server redirects to the tree
      if (r && !r.ok) { setError(r.error); setPin(''); input.current?.focus(); }
    });
  }

  if (people.length === 0) {
    return <div className="paper mt-8 w-full px-5 py-6 text-center"><p className="font-display text-2xl text-pine">The tree isn’t decorated yet</p><p className="mt-1 text-sm font-semibold text-bark">Nobody has been added. Run the seed script from the README to add the nine participants.</p></div>;
  }

  if (!who) {
    return (
      <section className="mt-8 w-full" aria-labelledby="who">
        <h2 id="who" className="mb-3 text-center text-3xl text-burgundy">Who’s peeking in?</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {people.map((p, i) => (
            <li key={p.id}>
              <button type="button" onClick={() => setWho(p)} className={`tag tv-${i % 9} w-full !min-w-0 !max-w-none !border-[3px] cursor-pointer !text-[1rem] [container-type:normal]`} style={{ minHeight: 64, borderRadius: '14px 20px 12px 22px / 20px 12px 22px 14px', borderWidth: 3 }}>
                <span className="font-display text-2xl leading-none relative z-10">{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section className="paper mt-8 w-full max-w-sm px-5 py-6" aria-labelledby="pin-h">
      <h2 id="pin-h" className="text-center text-3xl text-pine">Hi {who.name}!</h2>
      <form onSubmit={(e) => { e.preventDefault(); submit(pin); }} className="mt-3" autoComplete="off">
        <label htmlFor="pin" className="label text-center">Enter your 4-digit PIN</label>
        <div className="relative mx-auto my-3 flex w-fit gap-3" onClick={() => input.current?.focus()}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`grid h-14 w-12 place-items-center rounded-xl border-2 text-3xl ${i === pin.length ? 'border-forest bg-[#fffdf8] ring-4 ring-gold/60' : 'border-bark/45 bg-[#fffdf8]'}`} aria-hidden="true">{pin[i] ? '•' : ''}</span>
          ))}
          <input
            id="pin" ref={input} value={pin} type="password" inputMode="numeric" pattern="[0-9]*" maxLength={4}
            autoComplete="one-time-code" aria-describedby={error ? 'pin-err' : undefined} disabled={pending}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); setPin(v); if (v.length === 4) submit(v); }}
          />
        </div>
        {error && <p id="pin-err" role="alert" className="mb-3 rounded-xl border-2 border-cranberry bg-[#fbe9e4] px-3 py-2 text-center text-sm font-bold text-burgundy">{error}</p>}
        <button className="btn btn-primary w-full" disabled={pin.length !== 4 || pending}>{pending ? 'Opening the door…' : 'Come on in'}</button>
        <button type="button" className="btn btn-ghost mt-2 w-full" onClick={() => { setWho(null); setPin(''); setError(''); }} disabled={pending}>That’s not me</button>
      </form>
    </section>
  );
}
