'use client';
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto grid min-h-[60dvh] max-w-md place-items-center px-4">
      <div className="paper px-6 py-8 text-center">
        <p className="font-display text-3xl text-burgundy">Oh no, a tangled string of lights!</p>
        <p className="mt-2 font-semibold text-bark">Something went wrong while loading this page. Nothing has been lost. Please try again.</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button className="btn btn-primary" onClick={reset}>Try again</button>
          <a className="btn btn-ghost" href="/">Back to the tree</a>
        </div>
      </div>
    </div>
  );
}
