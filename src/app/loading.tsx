export default function Loading() {
  return (
    <div className="grid min-h-[60dvh] place-items-center px-4" role="status" aria-live="polite">
      <div className="text-center">
        <div className="loader" aria-hidden="true"><span /><span /><span /><span /></div>
        <p className="mt-5 font-display text-2xl text-pine">Wrapping things up…</p>
      </div>
    </div>
  );
}
