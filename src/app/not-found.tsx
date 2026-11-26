import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="mx-auto grid min-h-[60dvh] max-w-md place-items-center px-4">
      <div className="paper px-6 py-8 text-center">
        <p className="font-display text-3xl text-pine">That page isn’t under the tree</p>
        <p className="mt-2 font-semibold text-bark">We couldn’t find what you were looking for.</p>
        <Link href="/" className="btn btn-primary mt-5">Back to the tree</Link>
      </div>
    </div>
  );
}
