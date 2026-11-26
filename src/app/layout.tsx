import type { Metadata, Viewport } from 'next';
import './globals.css';
import { CrayonDefs } from '@/components/scene/crayon';

export const metadata: Metadata = {
  title: { default: 'Our Christmas Wishlist', template: '%s · Our Christmas Wishlist' },
  description: 'A little something for everyone, wrapped in Christmas magic.',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#254334' };

// Applies the saved "calm mode" before first paint so there is no flash of animation.
const calmScript = `try{if(localStorage.getItem('ocw-calm')==='1')document.documentElement.dataset.calm='1'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><script dangerouslySetInnerHTML={{ __html: calmScript }} /></head>
      <body>
        <CrayonDefs />
        {children}
      </body>
    </html>
  );
}
